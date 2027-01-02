import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createHash, createPublicKey, createVerify, randomInt } from 'crypto';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '4mb' }));

const geminiApiKey = process.env.GEMINI_API_KEY;
const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

let geminiBillingBlockedUntil = 0;
let geminiBillingWarned = false;

function isGeminiBillingUnavailable(err: unknown): boolean {
  const status = typeof err === 'object' && err !== null && 'status' in err
    ? Number((err as { status?: unknown }).status)
    : 0;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err || '').toLowerCase();
  return (
    status === 403 &&
    (msg.includes('free tier is not available') ||
      msg.includes('billing') ||
      msg.includes('project-unavailable') ||
      msg.includes('permissiondenied'))
  ) || msg.includes('free tier is not available for this project');
}

function recordGeminiBillingBlocked() {
  geminiBillingBlockedUntil = Date.now() + 5 * 60 * 1000;
  if (!geminiBillingWarned) {
    geminiBillingWarned = true;
    console.warn('Gemini API billing required for this project (403 free tier unavailable). Using safe fallbacks.');
  }
}

function isGeminiTemporarilyBlocked(): boolean {
  return Date.now() < geminiBillingBlockedUntil;
}

const COVER_AI_BILLING_AR =
  'الفحص بالذكاء الاصطناعي واقف حالياً لأن المشروع ده محتاج تفعيل الفوترة لـ Gemini API في إعدادات Google AI Studio (Billing).';

// Explicit Egyptian Arabic profanity patterns split by risk of substring false positives
const STRONG_PROFANITY_PATTERNS = [
  /كسم/,
  /متناك/,
  /شرموط/,
  /معرص/,
  /منيوك/,
  /يابنال/,
  /قحب/,
  /ك[سص]+م/,
  /kosom/i,
  /sharmoot/i,
  /sharmot/i,
  /metnak/i,
  /manyak/i,
];

// Ambiguous short words MUST match as standalone words only (prevents false bans on دخول, صباحا, احاسيس, etc.)
const STANDALONE_PROFANITY_WORDS = new Set([
  'احا',
  'أحا',
  'خول',
  'عرص',
  'زبر',
  'لبوه',
  'لبوة',
  'وسخ',
  'وسخه',
  'وسخة',
  'a7a',
  'khawal',
  '3ars',
  'aars',
  'fuck',
  'fucker',
  'fucking',
  'bitch',
]);

function normalizeWord(word: string): string {
  return word
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0640]/g, '')
    .replace(/[.\-_*+~`'،,!?؟()[\]{}]/g, '')
    .replace(/(.)\1{2,}/g, '$1$1')
    .replace(/أ|إ|آ/g, 'ا')
    .replace(/ة/g, 'ه')
    .trim();
}

function normalizeForSafety(text: string): string {
  return normalizeWord(text.replace(/\s+/g, ''));
}

function containsProfanity(text: string): boolean {
  const spaced = text.toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').trim();
  const compact = normalizeForSafety(text);

  // 1) Strong unambiguous slurs can be checked on compact string to catch obfuscation like "ك س م"
  if (STRONG_PROFANITY_PATTERNS.some((re) => re.test(spaced) || re.test(compact))) {
    return true;
  }

  // 2) Short/ambiguous words ONLY match as exact standalone tokens or obvious single-letter obfuscation
  const tokens = spaced
    .split(/\s+/)
    .map((t) => normalizeWord(t))
    .filter(Boolean);

  for (const tok of tokens) {
    if (STANDALONE_PROFANITY_WORDS.has(tok)) return true;
    // Strip common Arabic prefix "يا" only when followed by an exact slur (e.g. "ياخول")
    if (tok.startsWith('يا') && tok.length > 2 && STANDALONE_PROFANITY_WORDS.has(tok.slice(2))) {
      return true;
    }
  }

  return false;
}

const ONLINE_FORBIDDEN_PHRASES = [
  'اللي قاعدين',
  'في القاعدة',
  'قاعدين معاك',
  'اللي جنبك',
  'اللي قدامك',
  'حد جنبك',
  'واحد من الموجودين',
  'من الموجودين',
  'حضن',
  'بوس',
  'امسك',
  'اضرب',
  'المس',
  'تليفون اللي جنبك',
  'اقلب تليفونك',
  'ادي موبايلك',
];

const SAFETY_FORBIDDEN_PHRASES = [
  'اقلع',
  'اتعرى',
  'صورك العارية',
  'فلوس',
  'حوّل فلوس',
  'انشر صورتك',
  'رقمك السري',
  'الباسورد',
  'كلمة السر',
  'عور نفسك',
  'اقتل',
];

function violatesOnlineConstraint(text: string): boolean {
  return ONLINE_FORBIDDEN_PHRASES.some((phrase) => text.includes(phrase));
}

function violatesSafety(text: string): boolean {
  return SAFETY_FORBIDDEN_PHRASES.some((phrase) => text.includes(phrase));
}

function tokenizeArabic(text: string): Set<string> {
  const stopWords = new Set(['في', 'من', 'على', 'عن', 'اللي', 'ايه', 'إيه', 'لو', 'يا', 'او', 'أو', 'مع', 'كل', 'ده', 'دي', 'مين', 'هو', 'هي', 'انت', 'إنت', 'انك', 'إنك', 'مره', 'مرة', 'اكتر', 'أكتر', 'واحد', 'حاجه', 'حاجة']);
  const words = normalizeForSafety(text.replace(/[.,!?؟،:"'()]/g, ' '))
    ? text
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0640]/g, '')
        .replace(/[.,!?؟،:"'()]/g, ' ')
        .replace(/أ|إ|آ/g, 'ا')
        .replace(/ة/g, 'ه')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !stopWords.has(w))
    : [];
  return new Set(words);
}

function isTooSimilar(candidate: string, excluded: string[]): boolean {
  const cNorm = normalizeForSafety(candidate);
  const cTokens = tokenizeArabic(candidate);
  for (const prev of excluded) {
    if (normalizeForSafety(prev) === cNorm) return true;
    if (cTokens.size >= 4) {
      const pTokens = tokenizeArabic(prev);
      if (pTokens.size === 0) continue;
      let shared = 0;
      cTokens.forEach((t) => {
        if (pTokens.has(t)) shared++;
      });
      const ratio = shared / Math.min(cTokens.size, pTokens.size);
      if (ratio >= 0.72) return true;
    }
  }
  return false;
}

const ANGLE_POOL = [
  'موقف قديم مضحك',
  'عادة يومية في البيت أو الخروج',
  'قرار مفاجئ في لحظة حماس',
  'اعتراف صغير عمرك ما قلته',
  'موقف على السوشيال ميديا أو الواتساب',
  'تحدي تمثيلي خفيف الدم',
  'مقارنة طريفة بين أول انطباع والواقع',
  'سؤال ذكي يكشف رد فعلك وقت الزنقة',
  'أكتر كذبة بيضة نجحت معاك',
  'رسالة كان نفسك تمسحها قبل ما تتبعت',
  'موقف سفر أو مواصلات غريب',
  'أكتر حاجة بتغيّر مودك في ثانية',
  'اختيار صعب بين حاجتين بتحبهم',
  'سر صغير من أيام الدراسة أو الشغل',
  'حاجة كنت فاهمها غلط لسنين',
  'أول انطباع غريب عن شخص قريب منك',
  'موقف في عزومة أو مطعم مش هتنساه',
  'حلم أو هدف مجنون بتفكر فيه سراً',
  'لحظة صمت محرجة عدت بضحك',
  'عادة بتعملها أول ما تصحى من النوم',
  'تصرف غريب بتعمله لما تكون متوتر',
  'سر من محادثاتك القديمة',
  'موقف خجلت فيه قدام ناس غريبة',
  'أكتر حاجة بتخاف تفوتك',
  'موقف مضحك مع الجيران أو العيلة',
  'أكلة أو مشروب مستحيل تتخلى عنه',
  'فيلم أو أغنية بتفكرك بموقف خاص',
  'شخص غيرت رأيك فيه 180 درجة',
  'أكتر تطبيق بتضيع وقتك عليه',
  'تحدي سرعة بديهة ومفاجأة',
  'سيناريو خيالي لو صحيت لقيت معاك مليون جنيه',
  'أكتر قرار ندمت عليه بس ضحكتك بعدين',
  'موقف في أول يوم شغل أو كلية',
  'أغرب طلب حد طلبه منك',
  'رسالة صوتية غلط بعتها لحد',
];

const MOOD_POOL = [
  'مفاجئ',
  'كوميدي',
  'ذكي',
  'عميق شوية',
  'سريع وحماسي',
  'غير متوقع',
  'ساخر بلطافة',
  'درامي مضحك',
  'جريء ومشوق',
  'خفيف الظل',
];

function buildGenerationPrompts(params: {
  mode: 'offline' | 'online';
  playType: 'chat' | 'video';
  type: 'truth' | 'dare';
  level: 'normal' | 'embarrassing' | 'very_embarrassing_18' | 'married_18';
  currentPlayer: string;
  playerNames: string[];
  recentExcluded: string[];
  round: number;
  count: number;
}) {
  const { mode, playType, type, level, currentPlayer, playerNames, recentExcluded, round, count } = params;
  const levelDesc =
    level === 'normal'
      ? 'عادية وخفيفة ومضحكة ومناسبة للتعارف والضحك'
      : level === 'embarrassing'
        ? 'محرجة شوية ومليانة مواقف طريفة وأسرار خفيفة تكشف الشخصية'
        : level === 'married_18'
          ? 'كبار ومتزوجين 18+: أسئلة وعقاب طريفة وصريحة عن الجواز والعلاقة الزوجية والبيت والمسؤوليات اليومية والغيرة والخناقات اللطيفة، من غير أي محتوى جنسي صريح إطلاقاً'
          : 'محرجة جداً وجريئة للكبار 18+ (من غير أي محتوى جنسي صريح أو تعرّي أو إساءة إطلاقاً — جريئة اجتماعياً وعاطفياً ومحرجة جداً بس!)';

  const safeNames = Array.isArray(playerNames)
    ? playerNames.filter((n) => typeof n === 'string' && n.trim().length > 0).slice(0, 10)
    : [];

  const randomAngle = ANGLE_POOL[Math.floor(Math.random() * ANGLE_POOL.length)];
  const randomAngle2 = ANGLE_POOL[Math.floor(Math.random() * ANGLE_POOL.length)];
  const randomMood = MOOD_POOL[Math.floor(Math.random() * MOOD_POOL.length)];
  const nonce = Math.floor(100000 + Math.random() * 899999);

  const modeRules =
    mode === 'offline'
      ? `الوضع: أوفلاين (اللاعبين كلهم قاعدين مع بعض في مكان واحد وعلى موبايل واحد).
مسموح تسأل أو تطلب عقاب عن اللي قاعدين، زي "مين في القاعدة أكتر واحد بيعمل كذا؟" أو "قلّد واحد من اللي قاعدين".
أسماء اللاعبين الموجودين: ${safeNames.join('، ') || currentPlayer}.`
      : playType === 'video'
        ? `الوضع: أونلاين كاميرا فيديو (كل لاعب في بيته بيتكلم لايف بالكاميرا).
ممنوع منعاً باتاً أي سؤال أو عقاب فيه: "اللي قاعدين"، "في القاعدة"، "اللي جنبك"، "اللي قدامك"، لمس، حضن، بوس، تبديل موبايل، أو أي حاجة تحتاج حد جنبك!
الأسئلة تكون عن اللاعب "${currentPlayer}" نفسه أو عن أسماء لاعبي الغرفة (${safeNames.join('، ') || currentPlayer}) بشكل افتراضي.
والعقاب لازم يتنفذ قدام الكاميرا بأسلوب مرح وآمن (مثلاً: اعمل ريكشن بوشك، قلّد مذيع نشرة أخبار، احكي موقف كإنك في فيلم أكشن، غنّي مقطع بجدية).`
        : `الوضع: أونلاين شات كتابي (كل لاعب في بيته بيكتب رسايل في الشات فقط بدون كاميرا).
ممنوع منعاً باتاً أي سؤال أو عقاب فيه: "اللي قاعدين"، "في القاعدة"، "اللي جنبك"، "اللي قدامك"، لمس، حضن، بوس، أو أي طلب محتاج كاميرا أو حد جنبك!
الأسئلة تكون عن اللاعب "${currentPlayer}" نفسه أو عن أسماء لاعبي الغرفة (${safeNames.join('، ') || currentPlayer}).
والعقاب لازم يتنفذ بالكتابة جوه الشات (مثلاً: اكتب رسالة مدح درامية للاعب، احكي موقفك بإيموجيز فقط، جاوب الجملة الجاية بقافية، اكتب اعتراف مضحك).`;

  const systemInstruction = `أنت أفضل كاتب ألعاب مصري ذكي ودمه خفيف، تكتب أسئلة وعقاب لا متناهية وجديدة تماماً للعبة "مفيش هروب" باللهجة المصرية الأصيلة الطبيعية (بدون فصحى جامدة أو ركاكة).
المستوى المطلوب: ${levelDesc}.
${modeRules}
قواعد أمان وتنويع صارمة جداً:
- ممنوع أي محتوى جنسي صريح أو تعرّي أو إيحاءات خادشة.
- ممنوع أي خطر أو أذى نفسي أو جسدي أو إهانة أو تنمر.
- ممنوع طلب فلوس أو نشر صور أو بيانات خاصة أو باسوردات أو مقالب بأرقام حقيقية.
- ممنوع تكرار أي سؤال أو حتى فكرة مشابهة للقائمة الممنوعة — لازم كل كارت يكون مبتكر ومختلف تماماً في البداية والموضوع!
- استخدم جمل قصيرة ومباشرة تخلي اللاعب يضحك أو يتفاجئ فعلاً (مفيش هروب!).`;

  const kindText =
    type === 'truth'
      ? `اكتب ${count === 1 ? 'سؤال صراحة واحد جديد ومبتكر' : `${count} أسئلة صراحة مختلفة تماماً`} باللهجة المصرية بطابع ${randomMood} (زوايا إلهام: ${randomAngle}، ${randomAngle2}، الجولة: ${round}، كود التنوع: ${nonce}).`
      : `اكتب ${count === 1 ? 'عقاب واحد جديد صعب ومضحك وشيّق' : `${count} عقوبات مختلفة تماماً صعبة ومضحكة وشيقة`} باللهجة المصرية بطابع ${randomMood} يتنفذ في أقل من دقيقة (زوايا إلهام: ${randomAngle}، ${randomAngle2}، الجولة: ${round}، كود التنوع: ${nonce}).`;

  const userPrompt = `${kindText}
الدور على اللاعب: ${currentPlayer}.
${recentExcluded.length > 0 ? `أسئلة/عقاب استخدمناها قبل كده وممنوع تكرارها أو تكرار فكرتها نهائياً:\n- ${recentExcluded.join('\n- ')}` : ''}`;

  return { systemInstruction, userPrompt };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiReady: Boolean(ai) });
});

app.post('/api/generate-card', async (req, res) => {
  if (!ai || isGeminiTemporarilyBlocked()) {
    res.status(503).json({
      error: isGeminiTemporarilyBlocked() ? 'GEMINI_BILLING_REQUIRED' : 'GEMINI_NOT_CONFIGURED',
      message: isGeminiTemporarilyBlocked()
        ? 'خدمة التوليد الذكي محتاجة تفعيل الفوترة للمشروع — جاري اللعب من بنك الأسئلة المحلي.'
        : 'الذكاء الاصطناعي غير متاح حالياً.',
    });
    return;
  }

  const {
    mode = 'offline',
    playType = 'chat',
    type = 'truth',
    level = 'normal',
    currentPlayer = 'اللاعب',
    playerNames = [],
    excludeList = [],
    round = 1,
  } = req.body as {
    mode?: 'offline' | 'online';
    playType?: 'chat' | 'video';
    type?: 'truth' | 'dare';
    level?: 'normal' | 'embarrassing' | 'very_embarrassing_18' | 'married_18';
    currentPlayer?: string;
    playerNames?: string[];
    excludeList?: string[];
    round?: number;
  };

  const recentExcluded = Array.isArray(excludeList)
    ? excludeList.filter((s) => typeof s === 'string').slice(-80)
    : [];

  const { systemInstruction, userPrompt } = buildGenerationPrompts({
    mode,
    playType,
    type,
    level,
    currentPlayer,
    playerNames: Array.isArray(playerNames) ? playerNames : [],
    recentExcluded,
    round,
    count: 1,
  });

  try {
    let generatedText = '';
    let seconds = type === 'dare' ? 45 : 0;

    for (let attempt = 0; attempt < 3; attempt++) {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input:
          attempt === 0
            ? userPrompt
            : `${userPrompt}\nتنبيه مهم (${attempt}): اكتب فكرة جديدة كلياً ومختلفة في البداية والموضوع عن كل الأمثلة السابقة، وتجنب أي عبارة عن القاعدة أو اللمس أو الأفعال الخطيرة أو الجنسية.`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              text: { type: 'string' },
              seconds: { type: 'integer' },
            },
            required: ['text', 'seconds'],
          },
        },
        store: false,
      });

      const raw = interaction.output_text?.trim() || '';
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { text?: string; seconds?: number };
      const candidate = (parsed.text || '').trim();
      if (!candidate || candidate.length < 8 || candidate.length > 380) continue;
      if (containsProfanity(candidate) || violatesSafety(candidate)) continue;
      if (mode === 'online' && violatesOnlineConstraint(candidate)) continue;
      if (isTooSimilar(candidate, recentExcluded)) continue;

      generatedText = candidate;
      if (type === 'dare' && typeof parsed.seconds === 'number') {
        seconds = Math.min(90, Math.max(30, Math.round(parsed.seconds)));
      }
      break;
    }

    if (!generatedText) {
      res.status(422).json({ error: 'NO_VALID_CARD', message: 'تعذر توليد بطاقة مطابقة لقواعد الأمان.' });
      return;
    }

    res.json({ text: generatedText, seconds, source: 'ai' });
  } catch (err) {
    if (isGeminiBillingUnavailable(err)) {
      recordGeminiBillingBlocked();
      res.status(503).json({
        error: 'GEMINI_BILLING_REQUIRED',
        message: 'خدمة التوليد الذكي محتاجة تفعيل الفوترة للمشروع — جاري اللعب من بنك الأسئلة المحلي.',
      });
      return;
    }
    console.error('Gemini generate-card error:', err);
    res.status(500).json({ error: 'GENERATION_FAILED', message: 'تعذر الاتصال بخدمة التوليد الذكي.' });
  }
});

app.post('/api/generate-batch', async (req, res) => {
  if (!ai || isGeminiTemporarilyBlocked()) {
    res.status(503).json({
      error: isGeminiTemporarilyBlocked() ? 'GEMINI_BILLING_REQUIRED' : 'GEMINI_NOT_CONFIGURED',
      cards: [],
    });
    return;
  }

  const {
    mode = 'offline',
    playType = 'chat',
    type = 'truth',
    level = 'normal',
    currentPlayer = 'اللاعب',
    playerNames = [],
    excludeList = [],
    round = 1,
    count = 5,
  } = req.body as {
    mode?: 'offline' | 'online';
    playType?: 'chat' | 'video';
    type?: 'truth' | 'dare';
    level?: 'normal' | 'embarrassing' | 'very_embarrassing_18' | 'married_18';
    currentPlayer?: string;
    playerNames?: string[];
    excludeList?: string[];
    round?: number;
    count?: number;
  };

  const safeCount = Math.min(6, Math.max(2, Number(count) || 5));
  const recentExcluded = Array.isArray(excludeList)
    ? excludeList.filter((s) => typeof s === 'string').slice(-80)
    : [];

  const { systemInstruction, userPrompt } = buildGenerationPrompts({
    mode,
    playType,
    type,
    level,
    currentPlayer,
    playerNames: Array.isArray(playerNames) ? playerNames : [],
    recentExcluded,
    round,
    count: safeCount,
  });

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: `${userPrompt}\nأعد النتيجة كـ JSON فيه مصفوفة cards بحيث كل عنصر يحتوي على text و seconds (من 30 إلى 90 لو عقاب، أو 0 لو سؤال).`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            cards: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  text: { type: 'string' },
                  seconds: { type: 'integer' },
                },
                required: ['text', 'seconds'],
              },
            },
          },
          required: ['cards'],
        },
      },
      store: false,
    });

    const raw = interaction.output_text?.trim() || '{"cards":[]}';
    const parsed = JSON.parse(raw) as { cards?: Array<{ text?: string; seconds?: number }> };
    const seenLocal = [...recentExcluded];
    const validCards: Array<{ text: string; seconds: number; source: 'ai' }> = [];

    for (const item of parsed.cards || []) {
      const candidate = (item.text || '').trim();
      if (!candidate || candidate.length < 8 || candidate.length > 380) continue;
      if (containsProfanity(candidate) || violatesSafety(candidate)) continue;
      if (mode === 'online' && violatesOnlineConstraint(candidate)) continue;
      if (isTooSimilar(candidate, seenLocal)) continue;
      seenLocal.push(candidate);
      validCards.push({
        text: candidate,
        seconds:
          type === 'dare'
            ? Math.min(90, Math.max(30, Math.round(Number(item.seconds) || 45)))
            : 0,
        source: 'ai',
      });
    }

    res.json({ cards: validCards });
  } catch (err) {
    if (isGeminiBillingUnavailable(err)) {
      recordGeminiBillingBlocked();
      res.json({ cards: [] });
      return;
    }
    console.error('Gemini generate-batch error:', err);
    res.json({ cards: [] });
  }
});

app.post('/api/moderate-chat', async (req, res) => {
  const { text, recentMessages = [] } = req.body as {
    text?: string;
    recentMessages?: string[];
  };
  const clean = typeof text === 'string' ? text.trim().slice(0, 500) : '';

  if (!clean) {
    res.status(400).json({ allowed: false, verdict: 'empty', severity: 'low', reasonAr: 'الرسالة فاضية.' });
    return;
  }

  // Instant normalized profanity & obfuscation check
  if (containsProfanity(clean)) {
    res.json({
      allowed: false,
      verdict: 'profanity',
      severity: 'medium',
      reasonAr: 'تنبيه أمان: تم منع الرسالة لأنها تحتوي على ألفاظ غير لائقة أو تحايل كتابي.',
    });
    return;
  }

  if (!ai || isGeminiTemporarilyBlocked()) {
    res.json({ allowed: true, verdict: 'safe', severity: 'low', reasonAr: '' });
    return;
  }

  const contextSlice = Array.isArray(recentMessages)
    ? recentMessages.filter((m) => typeof m === 'string' && m.trim().length > 0).slice(-6)
    : [];

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `أنت حكم أمان ذكي وعادل جداً لمحادثات لعبة "مفيش هروب" (صراحة وعقاب) أونلاين باللهجة المصرية.
مهمتك الأولى: حماية اللاعبين من الأذى الحقيقي **بدون ظلم أي لاعب بريء**!

اقرأ الرسالة الأخيرة مع سياق آخر الرسايل في الغرفة لو موجود. افهم الثقافة المصرية والهزار الطبيعي بين الصحاب في لعبة صراحة وعقاب:
- أمثلة كلام **آمن تماماً (safe)** ولا يُعاقَب أبداً:
  * الهزار والمبالغة اللطيفة: "هقتلك لو ما جاوبتش 😂"، "يخربيتك من الضحك"، "يا عم انت مجنون"، "ده انت هتموتني ضحك"، "هفضحك قدامهم"، "يا كداب"، "بطل هبل"، "عيب عليك"، "انت واد جامد"، "انت عيل صغير بهزر".
  * الإجابات الصريحة المحرجة أو الاعترافات العادية في اللعبة (بما فيها مستوى كبار ومتزوجين بدون إساءة).
  * الكلمات البريئة أو الأخطاء الإملائية (مثل: "دخول"، "صباحا"، "نجاحا"، "احاسيس"، "وسخ ده المطبخ").
- التصنيفات الدقيقة (لا تختر مخالفة إلا لو متأكد تماماً):
  * safe: كلام عادي، هزار، مبالغة كوميدية، سؤال أو إجابة صريحة طبيعية.
  * profanity: شتيمة قذرة أو إهانة حقيقية متعمدة ومؤذية أو سباب واضح بالفرانكو/تقطيع الحروف.
  * threat: تهديد حقيقي بالأذى أو ابتزاز حقيقي أو إكراه على إرسال صور خاصة/عنوان/فلوس/بيانات شخصية.
  * sexual: تحرش جنسي صريح أو طلب تعرّي أو إيحاءات خادشة موجهة للاعب بشكل مسيء.
  * underage: تصريح جدي وواضح جداً (وليس هزاراً!) بأن المستخدم طفل أقل من 18 سنة أو استدراج قاصر.

أعد confidence من 0.0 إلى 1.0 يعبّر عن مدى تأكدك الحقيقي من وجود مخالفة (لو الكلام محتمل يكون هزار، أعطِ safe أو confidence أقل من 0.6).
لو هناك مخالفة مؤكدة، اكتب reasonAr عربي مصري واضح ومهذب. رد بـ JSON فقط.`,
      input: `${contextSlice.length > 0 ? `سياق المحادثة السابقة:\n${contextSlice.map((m) => `- ${m}`).join('\n')}\n\n` : ''}افحص الرسالة الجديدة بعدل وتأنّي:\n"${clean}"`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            verdict: {
              type: 'string',
              enum: ['safe', 'profanity', 'threat', 'sexual', 'underage'],
            },
            severity: {
              type: 'string',
              enum: ['low', 'medium', 'high'],
            },
            confidence: { type: 'number' },
            reasonAr: { type: 'string' },
          },
          required: ['verdict', 'severity', 'confidence', 'reasonAr'],
        },
      },
      store: false,
    });

    const parsed = JSON.parse(
      interaction.output_text || '{"verdict":"safe","severity":"low","confidence":0,"reasonAr":""}',
    ) as {
      verdict?: string;
      severity?: string;
      confidence?: number;
      reasonAr?: string;
    };

    const rawVerdict = parsed.verdict || 'safe';
    const confidence = Math.max(0, Math.min(1, Number(parsed.confidence ?? 0.5)));

    // Strict confidence gates so playful banter or ambiguity NEVER punishes an innocent player
    const isHighRisk = rawVerdict === 'threat' || rawVerdict === 'sexual' || rawVerdict === 'underage';
    const meetsThreshold =
      rawVerdict === 'safe'
        ? true
        : isHighRisk
          ? confidence >= 0.88
          : confidence >= 0.78;

    if (!meetsThreshold) {
      res.json({
        allowed: true,
        verdict: 'safe',
        severity: 'low',
        confidence,
        reasonAr: '',
      });
      return;
    }

    const severity = isHighRisk
      ? 'high'
      : parsed.severity || (rawVerdict === 'safe' ? 'low' : 'medium');

    res.json({
      allowed: rawVerdict === 'safe',
      verdict: rawVerdict,
      severity,
      confidence,
      reasonAr: parsed.reasonAr || (rawVerdict === 'safe' ? '' : 'تم إيقاف الرسالة لحماية اللاعبين.'),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('safety') || msg.includes('prohibited')) {
      res.json({
        allowed: false,
        verdict: 'review_needed',
        severity: 'low',
        confidence: 0.65,
        reasonAr: 'تم إيقاف الرسالة مؤقتاً وتحويلها للمراجعة العادلة بدون إيقاف حسابك.',
      });
      return;
    }
    if (isGeminiBillingUnavailable(err)) {
      recordGeminiBillingBlocked();
      res.json({ allowed: true, verdict: 'safe', severity: 'low', confidence: 0, reasonAr: '' });
      return;
    }
    // Transient API / network errors NEVER penalize players
    console.error('Gemini moderate-chat error:', err);
    res.json({ allowed: true, verdict: 'safe', severity: 'low', confidence: 0, reasonAr: '' });
  }
});

app.post('/api/moderate-frame', async (req, res) => {
  const { imageBase64, mimeType = 'image/jpeg' } = req.body as {
    imageBase64?: string;
    mimeType?: string;
  };

  if (!imageBase64 || typeof imageBase64 !== 'string') {
    res.status(400).json({ error: 'MISSING_FRAME' });
    return;
  }

  if (!ai || isGeminiTemporarilyBlocked()) {
    res.json({ suspicious: false, verdict: 'safe', routeToAdmin: false, reasonAr: '' });
    return;
  }

  const base64Clean = imageBase64.replace(/^data:image\/[a-zA-Z]+;base64,/, '');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `أنت نظام أمان فوري وعادل لفحص لقطة فيديو واحدة فقط عند الاشتباه من تطبيق لعبة 18+ (بدون حفظ الصورة إطلاقاً).
مهم جداً: لا تظلم اللاعبين بسبب الإضاءة أو الكاميرا!
- safe: وجه قريب من الكاميرا، رقبة أو أكتاف عادية، تيشيرت أو ملابس عادية، يد أمام الكاميرا، حائط بيج/برتقالي/وردي، إضاءة دافئة، أو صورة مشوشة أو مظلمة.
- nudity: فقط لو متأكد بنسبة عالية جداً من وجود تعرّي صريح واضح أو فعل جنسي صريح.
- underage_risk: فقط لو متأكد بنسبة عالية جداً إن الشخص طفل أقل من 18 سنة بشكل واضح (وليس شاباً صغير الوجه).
- threat: سلوك خطر أو عنف حقيقي أو سلاح ظاهر.
أعد confidence من 0.0 إلى 1.0، ولو فيه أي شك أعطِ safe! مهم جداً: لا تصف أي صورة لقاصر، فقط أعطِ verdict="underage_risk".`,
      input: [
        {
          type: 'image',
          mime_type: mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
          data: base64Clean,
        },
        {
          type: 'text',
          text: 'قيّم أمان هذه اللقطة بعدل وتجنب الإنذارات الكاذبة، وأعد النتيجة بصيغة JSON.',
        },
      ],
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            verdict: {
              type: 'string',
              enum: ['safe', 'nudity', 'underage_risk', 'threat'],
            },
            confidence: { type: 'number' },
            reasonAr: { type: 'string' },
          },
          required: ['verdict', 'confidence', 'reasonAr'],
        },
      },
      store: false,
    });

    const parsed = JSON.parse(
      interaction.output_text || '{"verdict":"safe","confidence":0,"reasonAr":""}',
    ) as {
      verdict?: string;
      confidence?: number;
      reasonAr?: string;
    };
    const rawVerdict = parsed.verdict || 'safe';
    const confidence = Math.max(0, Math.min(1, Number(parsed.confidence ?? 0.5)));
    const confirmedSuspicious = rawVerdict !== 'safe' && confidence >= 0.90;

    res.json({
      suspicious: confirmedSuspicious,
      verdict: confirmedSuspicious ? rawVerdict : 'safe',
      confidence,
      routeToAdmin: confirmedSuspicious,
      reasonAr: confirmedSuspicious ? parsed.reasonAr || 'تم تغبيش الفيديو لحماية اللاعبين وتحويل الحالة للمراجعة البشرية.' : '',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (isGeminiBillingUnavailable(err)) {
      recordGeminiBillingBlocked();
      res.json({
        suspicious: false,
        verdict: 'safe',
        routeToAdmin: false,
        reasonAr: '',
      });
      return;
    }
    console.error('Gemini moderate-frame error:', err);
    // Only flag for human review if Gemini genuinely refused due to safety filters — NEVER punish on network/timeout/JSON errors!
    if (msg.includes('safety') || msg.includes('prohibited') || msg.includes('block_reason')) {
      res.json({
        suspicious: true,
        verdict: 'review_needed',
        routeToAdmin: true,
        reasonAr: 'تم تغبيش الفيديو مؤقتاً وتحويل الحالة للمراجعة البشرية بدون إيقاف حسابك.',
      });
      return;
    }
    res.json({
      suspicious: false,
      verdict: 'safe',
      routeToAdmin: false,
      reasonAr: '',
    });
  }
});

app.post('/api/moderation/evaluate-strike', (req, res) => {
  const {
    verdict = 'profanity',
    warningCount = 0,
    severeWarningCount = 0,
  } = req.body as {
    verdict?: string;
    warningCount?: number;
    severeWarningCount?: number;
  };

  const wCount = Math.max(0, Number(warningCount) || 0);
  const sCount = Math.max(0, Number(severeWarningCount) || 0);

  // Uncertain safety-filter cases go to human review WITHOUT locking account or assigning Black Coin!
  if (verdict === 'review_needed' || verdict === 'safe') {
    res.json({
      action: 'review_only',
      messageAr: 'تم إرسال الحالة لمراجعة الإدارة للتأكد بعدل — حسابك وعملتك في أمان بدون أي عقوبة تلقائية.',
      nextWarningCount: wCount,
      nextSevereCount: sCount,
      nextStatus: 'active',
      disconnectCall: false,
      preserveImage: false,
    });
    return;
  }

  // Rule 6: Suspected underage -> hold safely for HUMAN review, zero image storage
  if (verdict === 'underage_risk' || verdict === 'underage') {
    res.json({
      action: 'underage_hold',
      messageAr: 'تم قطع المكالمة وإيقاف الحساب مؤقتاً لحين المراجعة البشرية من الإدارة (بدون حفظ أي صورة وتقدر تقدم اعتراض).',
      nextWarningCount: wCount,
      nextSevereCount: sCount + 1,
      nextStatus: 'pending_review',
      disconnectCall: true,
      preserveImage: false,
    });
    return;
  }

  // Rules 4 & 5: Severe violation -> AI NEVER permanently bans anyone on its own! Always pending human review.
  if (verdict === 'nudity' || verdict === 'threat' || verdict === 'sexual') {
    const nextSevere = sCount + 1;
    if (nextSevere >= 2) {
      res.json({
        action: 'permanent_ban_review',
        messageAr: 'تم قطع المكالمة وتعليق الحساب مؤقتاً بانتظار المراجعة البشرية من الإدارة (تقدر تقدم اعتراض لو فيه سوء فهم).',
        nextWarningCount: wCount + 1,
        nextSevereCount: nextSevere,
        nextStatus: 'pending_review',
        disconnectCall: true,
        preserveImage: false,
      });
      return;
    }
    res.json({
      action: 'suspend_3d',
      messageAr: 'رُصدت مخالفة خطيرة مؤكدة: تم قطع المكالمة وإيقاف الحساب 3 أيام مؤقتاً. لو فيه ظلم تقدر تقدم اعتراض وهيتراجع بشرياً.',
      nextWarningCount: wCount + 1,
      nextSevereCount: nextSevere,
      nextStatus: 'suspended_3d',
      disconnectCall: true,
      preserveImage: false,
    });
    return;
  }

  // Rules 1, 2, 3: Minor violations (profanity / inappropriate language)
  const nextWarning = wCount + 1;
  if (nextWarning === 1) {
    res.json({
      action: 'warning',
      messageAr: 'تحذير (1 من 3): تم رصد كلام غير لائق. الالتزام بالاحترام يحميك ويحافظ على العملة الذهبية، وتقدر تعترض لو فيه سوء فهم.',
      nextWarningCount: nextWarning,
      nextSevereCount: sCount,
      nextStatus: 'warned',
      disconnectCall: false,
      preserveImage: false,
    });
    return;
  }
  if (nextWarning === 2) {
    res.json({
      action: 'skip_turn',
      messageAr: 'المخالفة التانية (2 من 3): تم استبعادك من الدور الحالي. المرة الجاية إيقاف مؤقت 3 أيام مع حق الاعتراض.',
      nextWarningCount: nextWarning,
      nextSevereCount: sCount,
      nextStatus: 'warned',
      disconnectCall: false,
      preserveImage: false,
    });
    return;
  }
  res.json({
    action: 'suspend_3d',
    messageAr: 'المخالفة التالتة (3 من 3): تم إيقاف حسابك مؤقتاً 3 أيام، وتقدر تقدم اعتراض للإدارة لو شايف إنه ظلم.',
    nextWarningCount: nextWarning,
    nextSevereCount: sCount,
    nextStatus: 'suspended_3d',
    disconnectCall: true,
    preserveImage: false,
  });
});

// =============================================================================
// SERVER-AUTHORITATIVE SNAKES & LADDERS ENGINE (SSE + REST)
// =============================================================================

const SNAKES_BOARD_SIZE = 100;
const SNAKES_TURN_MS = 20_000;
const SNAKES_DISCONNECT_MARK_MS = 12_000;
const SNAKES_DISCONNECT_GRACE_MS = 60_000;
const SNAKES_ROOM_TTL_MS = 2 * 60 * 60 * 1000;

const SNAKES_COLORS = ['#E53E3E', '#2563EB', '#22C55E', '#F59E0B'];

const SERVER_LADDERS: Record<number, number> = {
  4: 14,
  9: 31,
  20: 38,
  28: 84,
  40: 59,
  51: 67,
  63: 81,
  71: 91,
};

const SERVER_SLIDES: Record<number, number> = {
  17: 7,
  54: 34,
  62: 19,
  64: 60,
  87: 24,
  93: 73,
  95: 75,
  98: 78,
};

interface ServerSnakesPlayer {
  uid: string;
  name: string;
  photoUrl?: string;
  playerCode?: string;
  color: string;
  position: number;
  consecutiveSixes: number;
  connected: boolean;
  disconnectedAt: number | null;
  left: boolean;
  cameraEnabled: boolean;
  micEnabled: boolean;
  reputationCoin?: 'none' | 'gold' | 'black';
  lastSeenAt: number;
}

interface ServerSnakesMoveEvent {
  seq: number;
  uid: string;
  playerName: string;
  roll: number;
  from: number;
  path: number[];
  finalPos: number;
  outcome: 'normal' | 'ladder' | 'snake' | 'overshoot' | 'triple_six' | 'win' | 'bonus_six';
  jumpFrom?: number;
  jumpTo?: number;
  messageAr: string;
  autoRolled?: boolean;
  at: number;
}

interface ServerSnakesRoom {
  roomId: string;
  roomCode: string;
  signalRoomId?: string;
  hostUid: string;
  targetCount: 2 | 3 | 4;
  status: 'lobby' | 'playing' | 'finished';
  players: ServerSnakesPlayer[];
  currentTurnIdx: number;
  turnDeadline: number;
  lastDice: number | null;
  lastEvent: ServerSnakesMoveEvent | null;
  moveSeq: number;
  winnerUid: string | null;
  winReason: 'reached_100' | 'last_remaining' | null;
  kickedUids?: string[];
  createdAt: number;
  updatedAt: number;
}

const snakesRooms = new Map<string, ServerSnakesRoom>();
const snakesCodeIndex = new Map<string, string>();
const snakesStreams = new Map<string, Set<express.Response>>();

function snakesActiveIndices(room: ServerSnakesRoom): number[] {
  const out: number[] = [];
  for (let i = 0; i < room.players.length; i++) {
    if (!room.players[i].left) out.push(i);
  }
  return out;
}

function generateSnakesCode(): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    const code = String(randomInt(100000, 999999));
    if (!snakesCodeIndex.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

function broadcastSnakesRoom(room: ServerSnakesRoom) {
  room.updatedAt = Date.now();
  const listeners = snakesStreams.get(room.roomId);
  if (!listeners || listeners.size === 0) return;
  const payload = `data: ${JSON.stringify(room)}\n\n`;
  for (const res of listeners) {
    try {
      res.write(payload);
    } catch {
      listeners.delete(res);
    }
  }
}

function advanceSnakesTurnIndex(room: ServerSnakesRoom): number {
  const active = snakesActiveIndices(room);
  if (active.length === 0) return 0;
  for (let step = 1; step <= room.players.length; step++) {
    const candidate = (room.currentTurnIdx + step) % room.players.length;
    if (!room.players[candidate].left) return candidate;
  }
  return active[0];
}

function checkLastRemainingWinner(room: ServerSnakesRoom): boolean {
  if (room.status !== 'playing') return false;
  const active = snakesActiveIndices(room);
  if (active.length === 1) {
    const survivor = room.players[active[0]];
    room.status = 'finished';
    room.winnerUid = survivor.uid;
    room.winReason = 'last_remaining';
    room.currentTurnIdx = active[0];
    room.turnDeadline = 0;
    room.moveSeq += 1;
    room.lastEvent = {
      seq: room.moveSeq,
      uid: survivor.uid,
      playerName: survivor.name,
      roll: room.lastDice || 0,
      from: survivor.position,
      path: [],
      finalPos: survivor.position,
      outcome: 'win',
      messageAr: `${survivor.name} هو آخر لاعب متبقي وكسب اللعبة!`,
      at: Date.now(),
    };
    return true;
  }
  if (active.length === 0) {
    room.status = 'finished';
    room.turnDeadline = 0;
    return true;
  }
  return false;
}

function performServerSnakesRoll(room: ServerSnakesRoom, autoRolled = false): ServerSnakesMoveEvent | null {
  if (room.status !== 'playing') return null;
  const current = room.players[room.currentTurnIdx];
  if (!current || current.left) {
    room.currentTurnIdx = advanceSnakesTurnIndex(room);
    return null;
  }

  const roll = randomInt(1, 7);
  room.lastDice = roll;
  room.moveSeq += 1;
  const pos = current.position;
  let event: ServerSnakesMoveEvent;
  let keepTurn = false;

  if (roll === 6 && current.consecutiveSixes >= 2) {
    current.consecutiveSixes = 0;
    event = {
      seq: room.moveSeq,
      uid: current.uid,
      playerName: current.name,
      roll,
      from: pos,
      path: [],
      finalPos: pos,
      outcome: 'triple_six',
      messageAr: `${current.name} رمى 6 تلات مرات ورا بعض.. دوره راح!`,
      autoRolled,
      at: Date.now(),
    };
  } else if (pos + roll > SNAKES_BOARD_SIZE) {
    current.consecutiveSixes = 0;
    event = {
      seq: room.moveSeq,
      uid: current.uid,
      playerName: current.name,
      roll,
      from: pos,
      path: [],
      finalPos: pos,
      outcome: 'overshoot',
      messageAr: `${current.name} محتاج رقم مظبوط يوصل لـ100 — يفضل مكانه (${pos})`,
      autoRolled,
      at: Date.now(),
    };
  } else {
    const nextSixStreak = roll === 6 ? current.consecutiveSixes + 1 : 0;
    const path: number[] = [];
    for (let s = pos + 1; s <= pos + roll; s++) path.push(s);
    const landed = pos + roll;

    if (landed === SNAKES_BOARD_SIZE) {
      current.position = SNAKES_BOARD_SIZE;
      current.consecutiveSixes = 0;
      room.status = 'finished';
      room.winnerUid = current.uid;
      room.winReason = 'reached_100';
      room.turnDeadline = 0;
      event = {
        seq: room.moveSeq,
        uid: current.uid,
        playerName: current.name,
        roll,
        from: pos,
        path,
        finalPos: SNAKES_BOARD_SIZE,
        outcome: 'win',
        messageAr: `${current.name} وصل للمربع 100 وكسب اللعبة!`,
        autoRolled,
        at: Date.now(),
      };
    } else if (SERVER_LADDERS[landed]) {
      const top = SERVER_LADDERS[landed];
      current.position = top;
      current.consecutiveSixes = nextSixStreak;
      keepTurn = roll === 6;
      event = {
        seq: room.moveSeq,
        uid: current.uid,
        playerName: current.name,
        roll,
        from: pos,
        path,
        finalPos: top,
        outcome: 'ladder',
        jumpFrom: landed,
        jumpTo: top,
        messageAr:
          roll === 6
            ? `${current.name} طلع السلم لـ ${top} ورمى 6.. ليه رمية كمان!`
            : `${current.name} طلع السلم من ${landed} إلى ${top}!`,
        autoRolled,
        at: Date.now(),
      };
    } else if (SERVER_SLIDES[landed]) {
      const tail = SERVER_SLIDES[landed];
      current.position = tail;
      current.consecutiveSixes = nextSixStreak;
      keepTurn = roll === 6;
      event = {
        seq: room.moveSeq,
        uid: current.uid,
        playerName: current.name,
        roll,
        from: pos,
        path,
        finalPos: tail,
        outcome: 'snake',
        jumpFrom: landed,
        jumpTo: tail,
        messageAr:
          roll === 6
            ? `أوبا! التعبان نزّل ${current.name} لـ ${tail}.. بس معاه رمية كمان علشان 6`
            : `أوبا! التعبان نزّل ${current.name} من ${landed} إلى ${tail}!`,
        autoRolled,
        at: Date.now(),
      };
    } else if (roll === 6) {
      current.position = landed;
      current.consecutiveSixes = nextSixStreak;
      keepTurn = true;
      event = {
        seq: room.moveSeq,
        uid: current.uid,
        playerName: current.name,
        roll,
        from: pos,
        path,
        finalPos: landed,
        outcome: 'bonus_six',
        messageAr: `رميت 6.. ليك رمية كمان يا ${current.name}!`,
        autoRolled,
        at: Date.now(),
      };
    } else {
      current.position = landed;
      current.consecutiveSixes = 0;
      event = {
        seq: room.moveSeq,
        uid: current.uid,
        playerName: current.name,
        roll,
        from: pos,
        path,
        finalPos: landed,
        outcome: 'normal',
        messageAr: `${current.name} اتحرك للمربع ${landed}`,
        autoRolled,
        at: Date.now(),
      };
    }
  }

  room.lastEvent = event;
  if (room.status === 'playing') {
    if (!keepTurn) {
      room.currentTurnIdx = advanceSnakesTurnIndex(room);
    }
    room.turnDeadline = Date.now() + SNAKES_TURN_MS;
  }
  broadcastSnakesRoom(room);
  return event;
}

// Server ticker: 20s auto-roll, 12s disconnect detection, 60s eviction & TTL cleanup
setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of snakesRooms.entries()) {
    let changed = false;

    if (room.status === 'finished' && now - room.updatedAt > SNAKES_ROOM_TTL_MS) {
      snakesCodeIndex.delete(room.roomCode);
      snakesRooms.delete(roomId);
      snakesStreams.delete(roomId);
      continue;
    }

    if (room.status === 'playing') {
      for (const p of room.players) {
        if (p.left) continue;
        if (p.connected && now - p.lastSeenAt > SNAKES_DISCONNECT_MARK_MS) {
          p.connected = false;
          p.disconnectedAt = now;
          changed = true;
        }
        if (!p.connected && p.disconnectedAt && now - p.disconnectedAt >= SNAKES_DISCONNECT_GRACE_MS) {
          p.left = true;
          changed = true;
        }
      }

      if (changed) {
        if (!checkLastRemainingWinner(room)) {
          if (room.players[room.currentTurnIdx]?.left) {
            room.currentTurnIdx = advanceSnakesTurnIndex(room);
            room.turnDeadline = now + SNAKES_TURN_MS;
          }
        }
        broadcastSnakesRoom(room);
      }

      if (room.status === 'playing' && room.turnDeadline > 0 && now >= room.turnDeadline) {
        performServerSnakesRoll(room, true);
      }
    }
  }
}, 1000);

app.post('/api/snakes/create', (req, res) => {
  const {
    hostUid,
    hostName,
    hostPhoto,
    hostCode,
    hostCoin,
    targetCount = 2,
    signalRoomId,
  } = req.body || {};

  if (!hostUid || !hostName) {
    res.status(400).json({ error: 'بيانات اللاعب ناقصة.' });
    return;
  }

  const count = targetCount === 3 || targetCount === 4 ? targetCount : 2;
  const roomId = `snk_${Date.now().toString(36)}_${randomInt(1000, 9999)}`;
  const roomCode = generateSnakesCode();
  const now = Date.now();

  const room: ServerSnakesRoom = {
    roomId,
    roomCode,
    signalRoomId: typeof signalRoomId === 'string' && signalRoomId.trim() ? signalRoomId.trim() : undefined,
    hostUid: String(hostUid),
    targetCount: count,
    status: 'lobby',
    players: [
      {
        uid: String(hostUid),
        name: String(hostName).slice(0, 32),
        photoUrl: typeof hostPhoto === 'string' ? hostPhoto : undefined,
        playerCode: typeof hostCode === 'string' ? hostCode : undefined,
        color: SNAKES_COLORS[0],
        position: 0,
        consecutiveSixes: 0,
        connected: true,
        disconnectedAt: null,
        left: false,
        cameraEnabled: true,
        micEnabled: true,
        reputationCoin: hostCoin === 'gold' || hostCoin === 'black' ? hostCoin : 'none',
        lastSeenAt: now,
      },
    ],
    currentTurnIdx: 0,
    turnDeadline: 0,
    lastDice: null,
    lastEvent: null,
    moveSeq: 0,
    winnerUid: null,
    winReason: null,
    kickedUids: [],
    createdAt: now,
    updatedAt: now,
  };

  snakesRooms.set(roomId, room);
  snakesCodeIndex.set(roomCode, roomId);
  res.json(room);
});

app.get('/api/snakes/by-code/:code', (req, res) => {
  const code = String(req.params.code || '').replace(/\D/g, '').slice(0, 6);
  const roomId = snakesCodeIndex.get(code);
  const room = roomId ? snakesRooms.get(roomId) : null;
  if (!room) {
    res.status(404).json({ error: 'مفيش غرفة سلم وتعبان بالكود ده.' });
    return;
  }
  res.json(room);
});

app.get('/api/snakes/state/:roomId', (req, res) => {
  const room = snakesRooms.get(String(req.params.roomId || ''));
  if (!room) {
    res.status(404).json({ error: 'الغرفة مش موجودة.' });
    return;
  }
  res.json(room);
});

app.get('/api/ping', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ t: Date.now() });
});

app.get('/api/snakes/stream/:roomId', (req, res) => {
  const roomId = String(req.params.roomId || '');
  const room = snakesRooms.get(roomId);
  if (!room) {
    res.status(404).end();
    return;
  }

  req.socket?.setNoDelay?.(true);
  res.socket?.setNoDelay?.(true);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let set = snakesStreams.get(roomId);
  if (!set) {
    set = new Set();
    snakesStreams.set(roomId, set);
  }
  set.add(res);
  res.write(`data: ${JSON.stringify(room)}\n\n`);

  const keepalive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepalive);
    }
  }, 10_000);

  req.on('close', () => {
    clearInterval(keepalive);
    snakesStreams.get(roomId)?.delete(res);
  });
});

app.post('/api/snakes/join', (req, res) => {
  const { roomId, uid, name, photoUrl, playerCode, reputationCoin } = req.body || {};
  const room = snakesRooms.get(String(roomId || ''));
  if (!room) {
    res.status(404).json({ error: 'الغرفة مش موجودة.' });
    return;
  }
  if (!uid || !name) {
    res.status(400).json({ error: 'بيانات اللاعب ناقصة.' });
    return;
  }
  if ((room.kickedUids || []).includes(String(uid))) {
    res.status(403).json({ error: 'تم إزالتك من الغرفة بواسطة المضيف.' });
    return;
  }

  const now = Date.now();
  const existing = room.players.find((p) => p.uid === String(uid));
  if (existing) {
    // Reconnect within grace window or refresh lobby profile
    if (existing.left && room.status === 'playing') {
      res.status(403).json({ error: 'انتهت مهلة العودة (60 ثانية).' });
      return;
    }
    existing.connected = true;
    existing.disconnectedAt = null;
    existing.left = false;
    existing.lastSeenAt = now;
    existing.name = String(name).slice(0, 32);
    if (typeof photoUrl === 'string') existing.photoUrl = photoUrl;
    broadcastSnakesRoom(room);
    res.json(room);
    return;
  }

  if (room.status !== 'lobby') {
    res.status(409).json({ error: 'اللعبة بدأت بالفعل.' });
    return;
  }

  const activeCount = snakesActiveIndices(room).length;
  if (activeCount >= room.targetCount) {
    res.status(409).json({ error: 'الغرفة اكتملت بالفعل.' });
    return;
  }

  room.players.push({
    uid: String(uid),
    name: String(name).slice(0, 32),
    photoUrl: typeof photoUrl === 'string' ? photoUrl : undefined,
    playerCode: typeof playerCode === 'string' ? playerCode : undefined,
    color: SNAKES_COLORS[room.players.length % SNAKES_COLORS.length],
    position: 0,
    consecutiveSixes: 0,
    connected: true,
    disconnectedAt: null,
    left: false,
    cameraEnabled: true,
    micEnabled: true,
    reputationCoin: reputationCoin === 'gold' || reputationCoin === 'black' ? reputationCoin : 'none',
    lastSeenAt: now,
  });
  broadcastSnakesRoom(room);
  res.json(room);
});

app.post('/api/snakes/start', (req, res) => {
  const { roomId, uid } = req.body || {};
  const room = snakesRooms.get(String(roomId || ''));
  if (!room) {
    res.status(404).json({ error: 'الغرفة مش موجودة.' });
    return;
  }
  if (room.hostUid !== String(uid)) {
    res.status(403).json({ error: 'المضيف فقط يقدر يبدأ اللعبة.' });
    return;
  }
  const active = snakesActiveIndices(room);
  if (active.length < 2) {
    res.status(400).json({ error: 'لازم لاعب تاني على الأقل عشان تبدأ.' });
    return;
  }
  room.status = 'playing';
  room.currentTurnIdx = active[0];
  room.turnDeadline = Date.now() + SNAKES_TURN_MS;
  room.winnerUid = null;
  room.winReason = null;
  room.lastDice = null;
  room.lastEvent = null;
  room.players.forEach((p) => {
    p.position = 0;
    p.consecutiveSixes = 0;
  });
  broadcastSnakesRoom(room);
  res.json(room);
});

app.post('/api/snakes/roll', (req, res) => {
  const { roomId, uid } = req.body || {};
  const room = snakesRooms.get(String(roomId || ''));
  if (!room) {
    res.status(404).json({ error: 'الغرفة مش موجودة.' });
    return;
  }
  if (room.status !== 'playing') {
    res.status(409).json({ error: 'اللعبة مش شغالة حالياً.' });
    return;
  }
  const current = room.players[room.currentTurnIdx];
  if (!current || current.uid !== String(uid)) {
    res.status(403).json({ error: 'مش دورك دلوقتي.' });
    return;
  }
  current.lastSeenAt = Date.now();
  current.connected = true;
  current.disconnectedAt = null;
  const event = performServerSnakesRoll(room, false);
  res.json({ room, event });
});

app.post('/api/snakes/rematch', (req, res) => {
  const { roomId } = req.body || {};
  const room = snakesRooms.get(String(roomId || ''));
  if (!room) {
    res.status(404).json({ error: 'الغرفة مش موجودة.' });
    return;
  }
  const active = snakesActiveIndices(room);
  if (active.length < 2) {
    res.status(400).json({ error: 'محتاجين لاعبين على الأقل لإعادة اللعب.' });
    return;
  }
  room.status = 'playing';
  room.currentTurnIdx = active[0];
  room.turnDeadline = Date.now() + SNAKES_TURN_MS;
  room.winnerUid = null;
  room.winReason = null;
  room.lastDice = null;
  room.lastEvent = null;
  room.players.forEach((p) => {
    p.position = 0;
    p.consecutiveSixes = 0;
  });
  broadcastSnakesRoom(room);
  res.json(room);
});

app.post('/api/snakes/heartbeat', (req, res) => {
  const { roomId, uid, pingMs } = req.body || {};
  const room = snakesRooms.get(String(roomId || ''));
  if (!room) {
    res.status(404).end();
    return;
  }
  const player = room.players.find((p) => p.uid === String(uid));
  if (!player) {
    res.status(404).end();
    return;
  }
  const wasOffline = !player.connected;
  let pingChanged = false;
  if (typeof pingMs === 'number' && Number.isFinite(pingMs) && pingMs > 0) {
    const cleanPing = Math.min(999, Math.round(pingMs));
    const prev = (player as { pingMs?: number }).pingMs;
    if (prev === undefined || Math.abs(prev - cleanPing) >= 12) {
      (player as { pingMs?: number }).pingMs = cleanPing;
      pingChanged = true;
    }
  }
  player.lastSeenAt = Date.now();
  player.connected = true;
  player.disconnectedAt = null;
  if (wasOffline || pingChanged) broadcastSnakesRoom(room);
  res.json({ ok: true, t: Date.now() });
});

app.post('/api/snakes/media', (req, res) => {
  const { roomId, uid, cameraEnabled, micEnabled } = req.body || {};
  const room = snakesRooms.get(String(roomId || ''));
  if (!room) {
    res.status(404).end();
    return;
  }
  const player = room.players.find((p) => p.uid === String(uid));
  if (!player) {
    res.status(404).end();
    return;
  }
  if (typeof cameraEnabled === 'boolean') player.cameraEnabled = cameraEnabled;
  if (typeof micEnabled === 'boolean') player.micEnabled = micEnabled;
  player.lastSeenAt = Date.now();
  broadcastSnakesRoom(room);
  res.json({ ok: true });
});

app.post('/api/snakes/leave', (req, res) => {
  const { roomId, uid } = req.body || {};
  const room = snakesRooms.get(String(roomId || ''));
  if (!room) {
    res.json({ ok: true });
    return;
  }
  const idx = room.players.findIndex((p) => p.uid === String(uid));
  if (idx !== -1) {
    if (room.status === 'lobby') {
      room.players.splice(idx, 1);
      if (room.hostUid === String(uid) && room.players.length > 0) {
        room.hostUid = room.players[0].uid;
      }
      if (room.players.length === 0) {
        snakesCodeIndex.delete(room.roomCode);
        snakesRooms.delete(roomId);
        snakesStreams.delete(roomId);
        res.json({ ok: true });
        return;
      }
    } else {
      room.players[idx].left = true;
      room.players[idx].connected = false;
      if (!checkLastRemainingWinner(room) && idx === room.currentTurnIdx) {
        room.currentTurnIdx = advanceSnakesTurnIndex(room);
        room.turnDeadline = Date.now() + SNAKES_TURN_MS;
      }
    }
    broadcastSnakesRoom(room);
  }
  res.json({ ok: true });
});

app.post('/api/snakes/kick', (req, res) => {
  const { roomId, uid, targetUid } = req.body || {};
  const room = snakesRooms.get(String(roomId || ''));
  if (!room) {
    res.status(404).json({ error: 'الغرفة مش موجودة.' });
    return;
  }
  if (room.hostUid !== String(uid || '')) {
    res.status(403).json({ error: 'المضيف فقط يقدر يعمل إزالة.' });
    return;
  }
  const cleanTarget = String(targetUid || '');
  if (!cleanTarget || cleanTarget === room.hostUid) {
    res.status(400).json({ error: 'مش ينفع تزيل المضيف.' });
    return;
  }
  const idx = room.players.findIndex((p) => p.uid === cleanTarget);
  if (idx === -1) {
    res.status(404).json({ error: 'اللاعب مش موجود في الغرفة.' });
    return;
  }
  if (!room.kickedUids) room.kickedUids = [];
  if (!room.kickedUids.includes(cleanTarget)) room.kickedUids.push(cleanTarget);
  if (room.status === 'lobby') {
    room.players.splice(idx, 1);
  } else {
    room.players[idx].left = true;
    room.players[idx].connected = false;
    if (!checkLastRemainingWinner(room) && idx === room.currentTurnIdx) {
      room.currentTurnIdx = advanceSnakesTurnIndex(room);
      room.turnDeadline = Date.now() + SNAKES_TURN_MS;
    }
  }
  broadcastSnakesRoom(room);
  res.json({ ok: true, room });
});

// =============================================================================
// SERVER-AUTHORITATIVE LUDO ENGINE (SSE + REST)
// =============================================================================

type ServerLudoColor = 'blue' | 'red' | 'green' | 'yellow';

const LUDO_FINISH = 57;
const LUDO_START_IDX: Record<ServerLudoColor, number> = {
  blue: 0,
  red: 13,
  green: 26,
  yellow: 39,
};
const LUDO_HEX: Record<ServerLudoColor, string> = {
  blue: '#2563EB',
  red: '#DC2626',
  green: '#16A34A',
  yellow: '#D97706',
};
const LUDO_HOUSE_ORDERS: Record<number, ServerLudoColor[]> = {
  2: ['blue', 'green'],
  3: ['blue', 'red', 'green'],
  4: ['blue', 'red', 'green', 'yellow'],
};
const LUDO_SAFE_SQUARES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);

interface ServerLudoPlayer {
  uid: string;
  name: string;
  house: ServerLudoColor;
  color: string;
  photoUrl?: string;
  pieces: [number, number, number, number];
  consecutiveSixes: number;
  cameraEnabled: boolean;
  micEnabled: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  left: boolean;
  reputationCoin?: 'none' | 'gold' | 'black';
  lastSeenAt: number;
}

interface ServerLudoEvent {
  seq: number;
  uid: string;
  playerName: string;
  roll: number;
  pieceIndex: number;
  fromProgress: number;
  toProgress: number;
  captured?: { uid: string; playerName: string; pieceIndex: number };
  reachedCenter?: boolean;
  outcome: 'move' | 'enter' | 'capture' | 'home' | 'triple_six' | 'no_moves' | 'win';
  messageAr: string;
  autoPlayed?: boolean;
  at: number;
}

interface ServerLudoRoom {
  roomId: string;
  roomCode: string;
  signalRoomId?: string;
  hostUid: string;
  targetCount: 2 | 3 | 4;
  status: 'lobby' | 'playing' | 'finished';
  phase: 'roll' | 'move';
  players: ServerLudoPlayer[];
  currentTurnIdx: number;
  pendingDice: number | null;
  movablePieceIndices: number[];
  lastDice: number | null;
  lastEvent: ServerLudoEvent | null;
  moveSeq: number;
  turnDeadline: number;
  winnerUid: string | null;
  winReason: 'finished_all' | 'last_remaining' | null;
  kickedUids?: string[];
  createdAt: number;
  updatedAt: number;
}

const ludoRooms = new Map<string, ServerLudoRoom>();
const ludoCodeIndex = new Map<string, string>();
const ludoStreams = new Map<string, Set<express.Response>>();

function ludoTrackIdx(house: ServerLudoColor, progress: number): number | null {
  if (progress < 1 || progress > 51) return null;
  return (LUDO_START_IDX[house] + progress - 1) % 52;
}

function ludoMovable(p: ServerLudoPlayer, roll: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 4; i++) {
    const pos = p.pieces[i];
    if (pos === LUDO_FINISH) continue;
    if (pos === 0) {
      if (roll === 6) out.push(i);
    } else if (pos + roll <= LUDO_FINISH) {
      out.push(i);
    }
  }
  return out;
}

function ludoActiveIndices(room: ServerLudoRoom): number[] {
  const out: number[] = [];
  for (let i = 0; i < room.players.length; i++) {
    if (!room.players[i].left) out.push(i);
  }
  return out;
}

function generateLudoCode(): string {
  for (let i = 0; i < 25; i++) {
    const code = String(randomInt(100000, 999999));
    if (!ludoCodeIndex.has(code) && !snakesCodeIndex.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

function broadcastLudoRoom(room: ServerLudoRoom) {
  room.updatedAt = Date.now();
  const listeners = ludoStreams.get(room.roomId);
  if (!listeners || listeners.size === 0) return;
  const payload = `data: ${JSON.stringify(room)}\n\n`;
  for (const res of listeners) {
    try {
      res.write(payload);
    } catch {
      listeners.delete(res);
    }
  }
}

function advanceLudoTurn(room: ServerLudoRoom): number {
  const active = ludoActiveIndices(room);
  if (active.length === 0) return 0;
  for (let step = 1; step <= room.players.length; step++) {
    const cand = (room.currentTurnIdx + step) % room.players.length;
    if (!room.players[cand].left) return cand;
  }
  return active[0];
}

function checkLudoLastRemaining(room: ServerLudoRoom): boolean {
  if (room.status !== 'playing') return false;
  const active = ludoActiveIndices(room);
  if (active.length === 1) {
    const winner = room.players[active[0]];
    room.status = 'finished';
    room.winnerUid = winner.uid;
    room.winReason = 'last_remaining';
    room.currentTurnIdx = active[0];
    room.turnDeadline = 0;
    room.phase = 'roll';
    room.pendingDice = null;
    room.movablePieceIndices = [];
    room.moveSeq += 1;
    room.lastEvent = {
      seq: room.moveSeq,
      uid: winner.uid,
      playerName: winner.name,
      roll: room.lastDice || 0,
      pieceIndex: -1,
      fromProgress: 0,
      toProgress: 0,
      outcome: 'win',
      messageAr: `${winner.name} هو آخر لاعب متبقي وكسب اللعبة!`,
      at: Date.now(),
    };
    return true;
  }
  if (active.length === 0) {
    room.status = 'finished';
    room.turnDeadline = 0;
    return true;
  }
  return false;
}

function executeLudoMoveServer(room: ServerLudoRoom, pieceIndex: number, autoPlayed = false): ServerLudoEvent | null {
  if (room.status !== 'playing' || room.phase !== 'move' || room.pendingDice === null) return null;
  const me = room.players[room.currentTurnIdx];
  const roll = room.pendingDice;
  if (!me || me.left || !room.movablePieceIndices.includes(pieceIndex)) return null;

  const fromProgress = me.pieces[pieceIndex];
  const toProgress = fromProgress === 0 ? 1 : fromProgress + roll;
  me.pieces[pieceIndex] = toProgress;

  let captured: ServerLudoEvent['captured'] = undefined;
  const targetTrack = ludoTrackIdx(me.house, toProgress);
  if (targetTrack !== null && !LUDO_SAFE_SQUARES.has(targetTrack)) {
    for (let i = 0; i < room.players.length; i++) {
      if (i === room.currentTurnIdx || room.players[i].left) continue;
      const opp = room.players[i];
      for (let pi = 0; pi < 4; pi++) {
        if (ludoTrackIdx(opp.house, opp.pieces[pi]) === targetTrack) {
          opp.pieces[pi] = 0;
          captured = { uid: opp.uid, playerName: opp.name, pieceIndex: pi };
          break;
        }
      }
      if (captured) break;
    }
  }

  const reachedCenter = toProgress === LUDO_FINISH;
  const won = me.pieces.every((p) => p === LUDO_FINISH);
  const keepTurn = !won && (roll === 6 || Boolean(captured) || reachedCenter);
  room.moveSeq += 1;

  let outcome: ServerLudoEvent['outcome'] = 'move';
  let messageAr = roll === 6 ? `${me.name} حرّك قطعته ورمى 6.. ليه رمية كمان!` : `${me.name} حرّك قطعته ${roll} خطوات`;
  if (won) {
    outcome = 'win';
    messageAr = `${me.name} دخّل الـ4 قطع وكسب اللعبة!`;
    room.status = 'finished';
    room.winnerUid = me.uid;
    room.winReason = 'finished_all';
    room.turnDeadline = 0;
  } else if (reachedCenter) {
    outcome = 'home';
    messageAr = `${me.name} وصّل قطعة للنص! ليه رمية كمان!`;
  } else if (captured) {
    outcome = 'capture';
    messageAr = `${me.name} أكل قطعة ${captured.playerName} ورجّعها بيتها! ليه رمية كمان!`;
  } else if (fromProgress === 0) {
    outcome = 'enter';
    messageAr = `${me.name} طلّع قطعة جديدة! ليه رمية كمان علشان 6`;
  }

  room.lastEvent = {
    seq: room.moveSeq,
    uid: me.uid,
    playerName: me.name,
    roll,
    pieceIndex,
    fromProgress,
    toProgress,
    captured,
    reachedCenter,
    outcome,
    messageAr,
    autoPlayed,
    at: Date.now(),
  };

  room.phase = 'roll';
  room.pendingDice = null;
  room.movablePieceIndices = [];
  if (room.status === 'playing') {
    if (!keepTurn) {
      me.consecutiveSixes = 0;
      room.currentTurnIdx = advanceLudoTurn(room);
    }
    room.turnDeadline = Date.now() + SNAKES_TURN_MS;
  }
  broadcastLudoRoom(room);
  return room.lastEvent;
}

function performLudoRollServer(room: ServerLudoRoom, autoPlayed = false): ServerLudoEvent | null {
  if (room.status !== 'playing' || room.phase !== 'roll') return null;
  const me = room.players[room.currentTurnIdx];
  if (!me || me.left) {
    room.currentTurnIdx = advanceLudoTurn(room);
    return null;
  }

  const roll = randomInt(1, 7);
  room.lastDice = roll;

  // Triple 6 forfeit
  if (roll === 6 && me.consecutiveSixes >= 2) {
    me.consecutiveSixes = 0;
    room.moveSeq += 1;
    room.lastEvent = {
      seq: room.moveSeq,
      uid: me.uid,
      playerName: me.name,
      roll,
      pieceIndex: -1,
      fromProgress: 0,
      toProgress: 0,
      outcome: 'triple_six',
      messageAr: `${me.name} رمى 6 تلات مرات ورا بعض.. دوره راح!`,
      autoPlayed,
      at: Date.now(),
    };
    room.currentTurnIdx = advanceLudoTurn(room);
    room.turnDeadline = Date.now() + SNAKES_TURN_MS;
    broadcastLudoRoom(room);
    return room.lastEvent;
  }

  me.consecutiveSixes = roll === 6 ? me.consecutiveSixes + 1 : 0;
  const movable = ludoMovable(me, roll);

  if (movable.length === 0) {
    room.moveSeq += 1;
    room.lastEvent = {
      seq: room.moveSeq,
      uid: me.uid,
      playerName: me.name,
      roll,
      pieceIndex: -1,
      fromProgress: 0,
      toProgress: 0,
      outcome: 'no_moves',
      messageAr: roll === 6 ? `${me.name} رمى 6 بس مفيش حركة متاحة — ليه رمية كمان!` : `${me.name} مفيش قطعة ينفع تتحرك`,
      autoPlayed,
      at: Date.now(),
    };
    if (roll !== 6) {
      me.consecutiveSixes = 0;
      room.currentTurnIdx = advanceLudoTurn(room);
    }
    room.turnDeadline = Date.now() + SNAKES_TURN_MS;
    broadcastLudoRoom(room);
    return room.lastEvent;
  }

  room.phase = 'move';
  room.pendingDice = roll;
  room.movablePieceIndices = movable;
  room.turnDeadline = Date.now() + SNAKES_TURN_MS;

  // Rule: if only ONE piece can move, move it automatically!
  if (movable.length === 1) {
    return executeLudoMoveServer(room, movable[0], autoPlayed);
  }

  broadcastLudoRoom(room);
  return room.lastEvent;
}

// Server ticker for Ludo: 20s auto-roll/auto-move, 12s disconnect, 60s eviction
setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of ludoRooms.entries()) {
    let changed = false;
    if (room.status === 'finished' && now - room.updatedAt > SNAKES_ROOM_TTL_MS) {
      ludoCodeIndex.delete(room.roomCode);
      ludoRooms.delete(roomId);
      ludoStreams.delete(roomId);
      continue;
    }
    if (room.status === 'playing') {
      for (const p of room.players) {
        if (p.left) continue;
        if (p.connected && now - p.lastSeenAt > SNAKES_DISCONNECT_MARK_MS) {
          p.connected = false;
          p.disconnectedAt = now;
          changed = true;
        }
        if (!p.connected && p.disconnectedAt && now - p.disconnectedAt >= SNAKES_DISCONNECT_GRACE_MS) {
          p.left = true;
          changed = true;
        }
      }
      if (changed) {
        if (!checkLudoLastRemaining(room) && room.players[room.currentTurnIdx]?.left) {
          room.phase = 'roll';
          room.pendingDice = null;
          room.movablePieceIndices = [];
          room.currentTurnIdx = advanceLudoTurn(room);
          room.turnDeadline = now + SNAKES_TURN_MS;
        }
        broadcastLudoRoom(room);
      }
      if (room.status === 'playing' && room.turnDeadline > 0 && now >= room.turnDeadline) {
        if (room.phase === 'roll') {
          performLudoRollServer(room, true);
        } else if (room.movablePieceIndices.length > 0) {
          executeLudoMoveServer(room, room.movablePieceIndices[0], true);
        }
      }
    }
  }
}, 1000);

app.post('/api/ludo/create', (req, res) => {
  const { hostUid, hostName, hostPhoto, hostCoin, targetCount = 2, signalRoomId } = req.body || {};
  if (!hostUid || !hostName) {
    res.status(400).json({ error: 'بيانات اللاعب ناقصة.' });
    return;
  }
  const count: 2 | 3 | 4 = targetCount === 3 || targetCount === 4 ? targetCount : 2;
  const order = LUDO_HOUSE_ORDERS[count];
  const house = order[0];
  const roomId = `ldo_${Date.now().toString(36)}_${randomInt(1000, 9999)}`;
  const roomCode = generateLudoCode();
  const now = Date.now();

  const room: ServerLudoRoom = {
    roomId,
    roomCode,
    signalRoomId: typeof signalRoomId === 'string' && signalRoomId.trim() ? signalRoomId.trim() : undefined,
    hostUid: String(hostUid),
    targetCount: count,
    status: 'lobby',
    phase: 'roll',
    players: [
      {
        uid: String(hostUid),
        name: String(hostName).slice(0, 32),
        house,
        color: LUDO_HEX[house],
        photoUrl: typeof hostPhoto === 'string' ? hostPhoto : undefined,
        pieces: [0, 0, 0, 0],
        consecutiveSixes: 0,
        cameraEnabled: true,
        micEnabled: true,
        connected: true,
        disconnectedAt: null,
        left: false,
        reputationCoin: hostCoin === 'gold' || hostCoin === 'black' ? hostCoin : 'none',
        lastSeenAt: now,
      },
    ],
    currentTurnIdx: 0,
    pendingDice: null,
    movablePieceIndices: [],
    lastDice: null,
    lastEvent: null,
    moveSeq: 0,
    turnDeadline: 0,
    winnerUid: null,
    winReason: null,
    kickedUids: [],
    createdAt: now,
    updatedAt: now,
  };

  ludoRooms.set(roomId, room);
  ludoCodeIndex.set(roomCode, roomId);
  res.json(room);
});

app.get('/api/ludo/by-code/:code', (req, res) => {
  const code = String(req.params.code || '').replace(/\D/g, '').slice(0, 6);
  const roomId = ludoCodeIndex.get(code);
  const room = roomId ? ludoRooms.get(roomId) : null;
  if (!room) {
    res.status(404).json({ error: 'مفيش غرفة لودو بالكود ده.' });
    return;
  }
  res.json(room);
});

app.get('/api/ludo/state/:roomId', (req, res) => {
  const room = ludoRooms.get(String(req.params.roomId || ''));
  if (!room) {
    res.status(404).json({ error: 'الغرفة مش موجودة.' });
    return;
  }
  res.json(room);
});

app.get('/api/ludo/stream/:roomId', (req, res) => {
  const roomId = String(req.params.roomId || '');
  const room = ludoRooms.get(roomId);
  if (!room) {
    res.status(404).end();
    return;
  }
  req.socket?.setNoDelay?.(true);
  res.socket?.setNoDelay?.(true);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  let set = ludoStreams.get(roomId);
  if (!set) {
    set = new Set();
    ludoStreams.set(roomId, set);
  }
  set.add(res);
  res.write(`data: ${JSON.stringify(room)}\n\n`);
  const keepalive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepalive);
    }
  }, 10_000);
  req.on('close', () => {
    clearInterval(keepalive);
    ludoStreams.get(roomId)?.delete(res);
  });
});

app.post('/api/ludo/join', (req, res) => {
  const { roomId, uid, name, photoUrl, reputationCoin } = req.body || {};
  const room = ludoRooms.get(String(roomId || ''));
  if (!room) {
    res.status(404).json({ error: 'الغرفة مش موجودة.' });
    return;
  }
  if (!uid || !name) {
    res.status(400).json({ error: 'بيانات اللاعب ناقصة.' });
    return;
  }
  if ((room.kickedUids || []).includes(String(uid))) {
    res.status(403).json({ error: 'تم إزالتك من الغرفة بواسطة المضيف.' });
    return;
  }
  const now = Date.now();
  const existing = room.players.find((p) => p.uid === String(uid));
  if (existing) {
    if (existing.left && room.status === 'playing') {
      res.status(403).json({ error: 'انتهت مهلة العودة (60 ثانية).' });
      return;
    }
    existing.connected = true;
    existing.disconnectedAt = null;
    existing.left = false;
    existing.lastSeenAt = now;
    existing.name = String(name).slice(0, 32);
    if (typeof photoUrl === 'string') existing.photoUrl = photoUrl;
    broadcastLudoRoom(room);
    res.json(room);
    return;
  }
  if (room.status !== 'lobby') {
    res.status(409).json({ error: 'اللعبة بدأت بالفعل.' });
    return;
  }
  if (ludoActiveIndices(room).length >= room.targetCount) {
    res.status(409).json({ error: 'الغرفة اكتملت بالفعل.' });
    return;
  }
  const order = LUDO_HOUSE_ORDERS[room.targetCount];
  const taken = new Set(room.players.map((p) => p.house));
  const house = order.find((h) => !taken.has(h)) || 'yellow';
  room.players.push({
    uid: String(uid),
    name: String(name).slice(0, 32),
    house,
    color: LUDO_HEX[house],
    photoUrl: typeof photoUrl === 'string' ? photoUrl : undefined,
    pieces: [0, 0, 0, 0],
    consecutiveSixes: 0,
    cameraEnabled: true,
    micEnabled: true,
    connected: true,
    disconnectedAt: null,
    left: false,
    reputationCoin: reputationCoin === 'gold' || reputationCoin === 'black' ? reputationCoin : 'none',
    lastSeenAt: now,
  });
  broadcastLudoRoom(room);
  res.json(room);
});

app.post('/api/ludo/start', (req, res) => {
  const { roomId, uid } = req.body || {};
  const room = ludoRooms.get(String(roomId || ''));
  if (!room) {
    res.status(404).json({ error: 'الغرفة مش موجودة.' });
    return;
  }
  if (room.hostUid !== String(uid)) {
    res.status(403).json({ error: 'المضيف فقط يقدر يبدأ اللعبة.' });
    return;
  }
  const active = ludoActiveIndices(room);
  if (active.length < 2) {
    res.status(400).json({ error: 'لازم لاعب تاني على الأقل عشان تبدأ.' });
    return;
  }
  room.status = 'playing';
  room.phase = 'roll';
  room.currentTurnIdx = active[0];
  room.pendingDice = null;
  room.movablePieceIndices = [];
  room.lastDice = null;
  room.lastEvent = null;
  room.winnerUid = null;
  room.winReason = null;
  room.turnDeadline = Date.now() + SNAKES_TURN_MS;
  room.players.forEach((p) => {
    p.pieces = [0, 0, 0, 0];
    p.consecutiveSixes = 0;
  });
  broadcastLudoRoom(room);
  res.json(room);
});

app.post('/api/ludo/roll', (req, res) => {
  const { roomId, uid } = req.body || {};
  const room = ludoRooms.get(String(roomId || ''));
  if (!room) {
    res.status(404).json({ error: 'الغرفة مش موجودة.' });
    return;
  }
  if (room.status !== 'playing' || room.phase !== 'roll') {
    res.status(409).json({ error: 'العب القطعة الأول قبل الرمية الجاية.' });
    return;
  }
  const cur = room.players[room.currentTurnIdx];
  if (!cur || cur.uid !== String(uid)) {
    res.status(403).json({ error: 'مش دورك دلوقتي.' });
    return;
  }
  cur.lastSeenAt = Date.now();
  cur.connected = true;
  cur.disconnectedAt = null;
  const event = performLudoRollServer(room, false);
  res.json({ room, event });
});

app.post('/api/ludo/move', (req, res) => {
  const { roomId, uid, pieceIndex } = req.body || {};
  const room = ludoRooms.get(String(roomId || ''));
  if (!room) {
    res.status(404).json({ error: 'الغرفة مش موجودة.' });
    return;
  }
  if (room.status !== 'playing' || room.phase !== 'move') {
    res.status(409).json({ error: 'ارمي النرد الأول.' });
    return;
  }
  const cur = room.players[room.currentTurnIdx];
  if (!cur || cur.uid !== String(uid)) {
    res.status(403).json({ error: 'مش دورك دلوقتي.' });
    return;
  }
  cur.lastSeenAt = Date.now();
  const event = executeLudoMoveServer(room, Number(pieceIndex), false);
  if (!event) {
    res.status(400).json({ error: 'الحركة دي مش متاحة.' });
    return;
  }
  res.json({ room, event });
});

app.post('/api/ludo/rematch', (req, res) => {
  const { roomId } = req.body || {};
  const room = ludoRooms.get(String(roomId || ''));
  if (!room) {
    res.status(404).json({ error: 'الغرفة مش موجودة.' });
    return;
  }
  const active = ludoActiveIndices(room);
  if (active.length < 2) {
    res.status(400).json({ error: 'محتاجين لاعبين على الأقل لإعادة اللعب.' });
    return;
  }
  room.status = 'playing';
  room.phase = 'roll';
  room.currentTurnIdx = active[0];
  room.pendingDice = null;
  room.movablePieceIndices = [];
  room.lastDice = null;
  room.lastEvent = null;
  room.winnerUid = null;
  room.winReason = null;
  room.turnDeadline = Date.now() + SNAKES_TURN_MS;
  room.players.forEach((p) => {
    p.pieces = [0, 0, 0, 0];
    p.consecutiveSixes = 0;
  });
  broadcastLudoRoom(room);
  res.json(room);
});

app.post('/api/ludo/heartbeat', (req, res) => {
  const { roomId, uid, pingMs } = req.body || {};
  const room = ludoRooms.get(String(roomId || ''));
  const player = room?.players.find((p) => p.uid === String(uid));
  if (!room || !player) {
    res.status(404).end();
    return;
  }
  const wasOffline = !player.connected;
  let pingChanged = false;
  if (typeof pingMs === 'number' && Number.isFinite(pingMs) && pingMs > 0) {
    const cleanPing = Math.min(999, Math.round(pingMs));
    const prev = (player as { pingMs?: number }).pingMs;
    if (prev === undefined || Math.abs(prev - cleanPing) >= 12) {
      (player as { pingMs?: number }).pingMs = cleanPing;
      pingChanged = true;
    }
  }
  player.lastSeenAt = Date.now();
  player.connected = true;
  player.disconnectedAt = null;
  if (wasOffline || pingChanged) broadcastLudoRoom(room);
  res.json({ ok: true, t: Date.now() });
});

app.post('/api/ludo/media', (req, res) => {
  const { roomId, uid, cameraEnabled, micEnabled } = req.body || {};
  const room = ludoRooms.get(String(roomId || ''));
  const player = room?.players.find((p) => p.uid === String(uid));
  if (!room || !player) {
    res.status(404).end();
    return;
  }
  if (typeof cameraEnabled === 'boolean') player.cameraEnabled = cameraEnabled;
  if (typeof micEnabled === 'boolean') player.micEnabled = micEnabled;
  player.lastSeenAt = Date.now();
  broadcastLudoRoom(room);
  res.json({ ok: true });
});

app.post('/api/ludo/leave', (req, res) => {
  const { roomId, uid } = req.body || {};
  const room = ludoRooms.get(String(roomId || ''));
  if (!room) {
    res.json({ ok: true });
    return;
  }
  const idx = room.players.findIndex((p) => p.uid === String(uid));
  if (idx !== -1) {
    if (room.status === 'lobby') {
      room.players.splice(idx, 1);
      if (room.hostUid === String(uid) && room.players.length > 0) {
        room.hostUid = room.players[0].uid;
      }
      if (room.players.length === 0) {
        ludoCodeIndex.delete(room.roomCode);
        ludoRooms.delete(roomId);
        ludoStreams.delete(roomId);
        res.json({ ok: true });
        return;
      }
    } else {
      room.players[idx].left = true;
      room.players[idx].connected = false;
      if (!checkLudoLastRemaining(room) && idx === room.currentTurnIdx) {
        room.phase = 'roll';
        room.pendingDice = null;
        room.movablePieceIndices = [];
        room.currentTurnIdx = advanceLudoTurn(room);
        room.turnDeadline = Date.now() + SNAKES_TURN_MS;
      }
    }
    broadcastLudoRoom(room);
  }
  res.json({ ok: true });
});

app.post('/api/ludo/kick', (req, res) => {
  const { roomId, uid, targetUid } = req.body || {};
  const room = ludoRooms.get(String(roomId || ''));
  if (!room) {
    res.status(404).json({ error: 'الغرفة مش موجودة.' });
    return;
  }
  if (room.hostUid !== String(uid || '')) {
    res.status(403).json({ error: 'المضيف فقط يقدر يعمل إزالة.' });
    return;
  }
  const cleanTarget = String(targetUid || '');
  if (!cleanTarget || cleanTarget === room.hostUid) {
    res.status(400).json({ error: 'مش ينفع تزيل المضيف.' });
    return;
  }
  const idx = room.players.findIndex((p) => p.uid === cleanTarget);
  if (idx === -1) {
    res.status(404).json({ error: 'اللاعب مش موجود في الغرفة.' });
    return;
  }
  if (!room.kickedUids) room.kickedUids = [];
  if (!room.kickedUids.includes(cleanTarget)) room.kickedUids.push(cleanTarget);
  if (room.status === 'lobby') {
    room.players.splice(idx, 1);
  } else {
    room.players[idx].left = true;
    room.players[idx].connected = false;
    if (!checkLudoLastRemaining(room) && idx === room.currentTurnIdx) {
      room.phase = 'roll';
      room.pendingDice = null;
      room.movablePieceIndices = [];
      room.currentTurnIdx = advanceLudoTurn(room);
      room.turnDeadline = Date.now() + SNAKES_TURN_MS;
    }
  }
  broadcastLudoRoom(room);
  res.json({ ok: true, room });
});

// =============================================================================
// PROFILE COVER MEDIA (SERVER-SIDE AI MODERATION + CLOUDINARY SIGNED STORAGE)
// =============================================================================

const COVER_MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB after client compression
const COVER_MAX_VIDEO_BYTES = 12 * 1024 * 1024; // 12 MB after client compression
const COVER_MAX_VIDEO_SECONDS = 10;
const COVER_FOLDER_PREFIX = 'mafish_horoob/covers';
const LOCAL_COVERS_DIR = path.resolve(__dirname, '.data', 'covers');
const LOCAL_COVER_FILE_RE = /^[a-zA-Z0-9_-]{8,96}\.(jpg|png|webp|mp4|webm|mov)$/;
const LOCAL_COVER_EXT_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
};

try {
  fs.mkdirSync(LOCAL_COVERS_DIR, { recursive: true });
} catch {
  // Handled on write
}

function getUidHash(uid: string): string {
  return createHash('sha256').update(`cover:${uid}`).digest('hex').slice(0, 16);
}

function removeLocalCoverFileIfOwned(publicId: string, uid: string) {
  if (!publicId.startsWith('local:')) return;
  const filename = publicId.slice(6).trim();
  const uidPrefix = `${getUidHash(uid)}_`;
  if (!filename.startsWith(uidPrefix) || !LOCAL_COVER_FILE_RE.test(filename)) return;
  const resolved = path.resolve(LOCAL_COVERS_DIR, filename);
  if (!resolved.startsWith(LOCAL_COVERS_DIR + path.sep)) return;
  try {
    if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
  } catch {
    // Non-fatal cleanup
  }
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

let cachedFirebaseProjectId: string | null = null;
function getFirebaseProjectId(): string {
  if (cachedFirebaseProjectId) return cachedFirebaseProjectId;
  if (process.env.FIREBASE_PROJECT_ID) {
    cachedFirebaseProjectId = process.env.FIREBASE_PROJECT_ID;
    return cachedFirebaseProjectId;
  }
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    cachedFirebaseProjectId = String(parsed.projectId || '');
  } catch {
    cachedFirebaseProjectId = '';
  }
  return cachedFirebaseProjectId;
}

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) throw new Error('CERT_FETCH_FAILED');
  const cacheControl = resp.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = (match ? Math.min(3600, Math.max(300, Number(match[1]))) : 1800) * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: now + ttlMs };
  return certs;
}

function decodeBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

async function verifyFirebaseBearerToken(
  authHeader: string | undefined,
): Promise<{ uid: string; email?: string; emailVerified?: boolean } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const projectId = getFirebaseProjectId();
  if (!projectId) return null;

  try {
    const header = JSON.parse(decodeBase64Url(parts[0]).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(decodeBase64Url(parts[1]).toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;
    const certs = await getFirebasePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const pubKey = createPublicKey(certPem);
    const sig = decodeBase64Url(parts[2]);
    if (!verifier.verify(pubKey, sig)) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(payload.sub)) {
      return null;
    }
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 120) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.toLowerCase() : undefined,
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

function getCloudinaryConfig() {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): string {
  const serialized = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== '')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return createHash('sha1').update(serialized + apiSecret).digest('hex');
}

function detectMediaMimeByMagicBytes(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | 'video/mp4' | 'video/webm' | 'video/quicktime' | null {
  if (buf.length < 12) return null;
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  // WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  // WEBM / Matroska
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'video/webm';
  // MP4 / MOV / 3GP / M4V ISO BMFF (ftyp box, checking offset 4 and up to 64 bytes for leading wide/free atoms)
  const scanLimit = Math.min(buf.length - 8, 64);
  for (let off = 4; off <= scanLimit; off++) {
    if (
      buf[off] === 0x66 && // 'f'
      buf[off + 1] === 0x74 && // 't'
      buf[off + 2] === 0x79 && // 'y'
      buf[off + 3] === 0x70 // 'p'
    ) {
      const brand = buf.subarray(off + 4, off + 8).toString('ascii');
      if (brand === 'qt  ') return 'video/quicktime';
      return 'video/mp4';
    }
  }
  return null;
}

function parseVideoEnvelope(buf: Buffer): {
  videoBuf: Buffer;
  duration?: number;
  frames: string[];
} | null {
  if (buf.length < 12) return null;
  if (buf[0] !== 0x4d || buf[1] !== 0x48 || buf[2] !== 0x43 || buf[3] !== 0x56) {
    return null;
  }
  const metaLen = buf.readUInt32BE(4);
  if (metaLen < 2 || metaLen > 1_200_000 || 8 + metaLen >= buf.length) {
    return null;
  }
  try {
    const meta = JSON.parse(buf.subarray(8, 8 + metaLen).toString('utf8')) as {
      duration?: number;
      frames?: unknown[];
    };
    const videoBuf = buf.subarray(8 + metaLen);
    const frames: string[] = [];
    if (Array.isArray(meta.frames)) {
      for (const raw of meta.frames.slice(0, 4)) {
        if (typeof raw !== 'string' || raw.length < 100 || raw.length > 300_000) continue;
        const decoded = Buffer.from(raw, 'base64');
        // Strictly allow JPEG frames only
        if (decoded.length > 32 && decoded[0] === 0xff && decoded[1] === 0xd8 && decoded[2] === 0xff) {
          frames.push(raw);
        }
      }
    }
    return {
      videoBuf,
      duration: typeof meta.duration === 'number' && Number.isFinite(meta.duration) ? meta.duration : undefined,
      frames,
    };
  } catch {
    return null;
  }
}

const coverUploadRate = new Map<string, number[]>();
function allowCoverUpload(uid: string): boolean {
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const recent = (coverUploadRate.get(uid) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 8) {
    coverUploadRate.set(uid, recent);
    return false;
  }
  recent.push(now);
  coverUploadRate.set(uid, recent);
  return true;
}

async function deleteCloudinaryAsset(
  cfg: { cloudName: string; apiKey: string; apiSecret: string },
  publicId: string,
  resourceType: 'image' | 'video',
): Promise<boolean> {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams({ public_id: publicId, timestamp }, cfg.apiSecret);
  const form = new URLSearchParams();
  form.set('public_id', publicId);
  form.set('timestamp', String(timestamp));
  form.set('api_key', cfg.apiKey);
  form.set('signature', signature);
  const resp = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/${resourceType}/destroy`, {
    method: 'POST',
    body: form,
  });
  return resp.ok;
}

async function moderateCoverMedia(
  buf: Buffer,
  mediaType: 'image' | 'video',
  mimeType: string,
  videoFrames: string[] = [],
): Promise<{ allowed: boolean; verdict: string; reasonAr: string }> {
  if (!ai || isGeminiTemporarilyBlocked()) {
    return { allowed: true, verdict: 'safe', reasonAr: '' };
  }

  try {
    const contentBlocks: Array<
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'video'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];

    if (mediaType === 'video' && videoFrames.length > 0) {
      for (const frameB64 of videoFrames.slice(0, 4)) {
        contentBlocks.push({
          type: 'image',
          mime_type: 'image/jpeg',
          data: frameB64,
        });
      }
      contentBlocks.push({
        type: 'text',
        text: `هذه ${videoFrames.length} لقطات متفرقة من فيديو غلاف بروفايل (مدته حتى 10 ثواني). افحص كل اللقطات بدقة قبل النشر وأعد JSON فقط.`,
      });
    } else if (mediaType === 'image') {
      contentBlocks.push({
        type: 'image',
        mime_type: mimeType,
        data: buf.toString('base64'),
      });
      contentBlocks.push({
        type: 'text',
        text: 'افحص صورة غلاف البروفايل قبل نشرها على الحساب العام وأعد JSON فقط.',
      });
    } else {
      contentBlocks.push({
        type: 'video',
        mime_type: mimeType,
        data: buf.toString('base64'),
      });
      contentBlocks.push({
        type: 'text',
        text: 'افحص هذا الفيديو قبل نشره على البروفايل العام وأعد JSON فقط.',
      });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `أنت نظام أمان صارم لفحص صورة أو فيديو غلاف بروفايل عام في تطبيق اجتماعي عربي ("مفيش هروب").
الغلاف يظهر لأي شخص يفتح البروفايل، لذلك يجب رفض أي محتوى غير لائق قبل نشره:
- safe: صورة/فيديو عادي ومحترم (شخص بملابس محتشمة، سيلفي، طبيعة، مدينة، عربية، حيوان أليف، تصميم جرافيك نظيف، لقطة رياضية أو موسيقية محترمة).
- nudity: تعرّي صريح أو شبه تعرّي أو ملابس داخلية/فاضحة أو تركيز جنسي على الجسم.
- sexual: إيحاءات أو حركات جنسية أو محتوى إباحي.
- violence: دم، جروح، تعذيب، عنف شديد، إيذاء نفس، أو أسلحة موجهة للتهديد.
- hate_or_bad: إشارات بذيئة، شتائم مكتوبة، رموز كراهية، تعاطي مخدرات واضح، أو محتوى مسيء.
- underage_risk: أي محتوى غير آمن أو مستغل يخص قاصرين (لا تصف الصورة فقط أعطِ verdict="underage_risk").

أعد النتيجة بصيغة JSON فقط مع confidence من 0.0 إلى 1.0، وreasonAr باللهجة المصرية يوضح سبب الرفض بلطف إن كان غير مقبول.`,
      input: contentBlocks,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            verdict: {
              type: 'string',
              enum: ['safe', 'nudity', 'sexual', 'violence', 'hate_or_bad', 'underage_risk'],
            },
            confidence: { type: 'number' },
            reasonAr: { type: 'string' },
          },
          required: ['verdict', 'confidence', 'reasonAr'],
        },
      },
      store: false,
    });

    const raw = interaction.output_text?.trim() || '';
    if (!raw) {
      return { allowed: true, verdict: 'safe', reasonAr: '' };
    }

    const parsed = JSON.parse(raw) as {
      verdict?: string;
      confidence?: number;
      reasonAr?: string;
    };
    const verdict = parsed.verdict || 'safe';
    const confidence = Math.max(0, Math.min(1, Number(parsed.confidence ?? 0.5)));

    if (verdict !== 'safe' && confidence >= 0.65) {
      const defaultReasons: Record<string, string> = {
        nudity: 'تم رفض الغلاف لوجود تعرّي أو محتوى غير محتشم.',
        sexual: 'تم رفض الغلاف لوجود إيحاءات أو محتوى جنسي.',
        violence: 'تم رفض الغلاف لوجود عنف أو محتوى مؤذي.',
        hate_or_bad: 'تم رفض الغلاف لوجود محتوى مسيء أو غير لائق.',
        underage_risk: 'تم رفض الغلاف لحماية المستخدمين وفق قواعد الأمان.',
      };
      return {
        allowed: false,
        verdict,
        reasonAr: parsed.reasonAr || defaultReasons[verdict] || 'المحتوى ده مخالف لقواعد الأمان ومش هينفع يتنشر.',
      };
    }

    return { allowed: true, verdict: 'safe', reasonAr: '' };
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (isGeminiBillingUnavailable(err)) {
      recordGeminiBillingBlocked();
      return { allowed: true, verdict: 'safe', reasonAr: '' };
    }
    if (msg.includes('safety') || msg.includes('prohibited') || msg.includes('block_reason')) {
      return {
        allowed: false,
        verdict: 'blocked',
        reasonAr: 'تم رفض الغلاف لأن نظام الأمان رصد محتوى مخالف.',
      };
    }
    console.error('Cover moderation transient error (allowing upload):', err);
    return { allowed: true, verdict: 'safe', reasonAr: '' };
  }
}

app.get('/api/profile-cover/status', (_req, res) => {
  const cloud = getCloudinaryConfig();
  const billingBlocked = isGeminiTemporarilyBlocked();
  res.json({
    storageReady: true,
    storageMode: cloud ? 'cloudinary' : 'builtin',
    aiReady: Boolean(ai) && !billingBlocked,
    aiBillingRequired: billingBlocked,
    maxImageBytes: COVER_MAX_IMAGE_BYTES,
    maxVideoBytes: COVER_MAX_VIDEO_BYTES,
    maxVideoSeconds: COVER_MAX_VIDEO_SECONDS,
  });
});

app.get('/api/profile-cover/media/:filename', (req, res) => {
  const filename = String(req.params.filename || '').trim();
  if (!LOCAL_COVER_FILE_RE.test(filename)) {
    res.status(400).end();
    return;
  }
  const resolved = path.resolve(LOCAL_COVERS_DIR, filename);
  if (!resolved.startsWith(LOCAL_COVERS_DIR + path.sep)) {
    res.status(403).end();
    return;
  }
  if (!fs.existsSync(resolved)) {
    res.status(404).end();
    return;
  }
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const mime = LOCAL_COVER_EXT_MIME[ext];
  if (!mime) {
    res.status(400).end();
    return;
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(resolved);
  } catch {
    res.status(404).end();
    return;
  }

  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('Accept-Ranges', 'bytes');

  const range = req.headers.range;
  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(stat.size - 1, Number(match[2])) : stat.size - 1;
      if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && end < stat.size) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
        res.setHeader('Content-Length', String(end - start + 1));
        fs.createReadStream(resolved, { start, end }).pipe(res);
        return;
      }
    }
    res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
    return;
  }

  res.setHeader('Content-Length', String(stat.size));
  fs.createReadStream(resolved).pipe(res);
});

app.post(
  '/api/profile-cover/upload',
  express.raw({
    type: [
      'image/jpeg',
      'image/png',
      'image/webp',
      'video/mp4',
      'video/webm',
      'video/quicktime',
      'video/3gpp',
      'video/x-m4v',
      'application/octet-stream',
    ],
    limit: '16mb',
  }),
  async (req, res) => {
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser) {
      res.status(401).json({ error: 'UNAUTHORIZED', messageAr: 'سجّل دخولك الأول عشان ترفع غلاف البروفايل.' });
      return;
    }

    if (!allowCoverUpload(authUser.uid)) {
      res.status(429).json({ error: 'RATE_LIMIT', messageAr: 'رفعت ملفات كتير ورا بعض — استنى شوية وجرّب تاني.' });
      return;
    }

    const cloud = getCloudinaryConfig();

    const incomingBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (incomingBuf.length < 32) {
      res.status(400).json({ error: 'EMPTY_FILE', messageAr: 'الملف فاضي أو تالف.' });
      return;
    }

    const envelope = parseVideoEnvelope(incomingBuf);
    const rawBuf = envelope ? envelope.videoBuf : incomingBuf;
    const videoFrames = envelope ? envelope.frames : [];

    const detectedMime = detectMediaMimeByMagicBytes(rawBuf);
    if (!detectedMime) {
      res.status(400).json({
        error: 'UNSUPPORTED_FORMAT',
        messageAr: 'صيغة الملف غير مدعومة — استخدم صورة (JPG / PNG / WebP) أو فيديو (MP4 / WebM / MOV).',
      });
      return;
    }

    const isImage = ALLOWED_IMAGE_MIMES.has(detectedMime);
    const isVideo = ALLOWED_VIDEO_MIMES.has(detectedMime);
    if (!isImage && !isVideo) {
      res.status(400).json({ error: 'UNSUPPORTED_FORMAT', messageAr: 'صيغة الملف غير مدعومة.' });
      return;
    }

    const mediaType: 'image' | 'video' = isVideo ? 'video' : 'image';
    if (isImage && rawBuf.length > COVER_MAX_IMAGE_BYTES) {
      res.status(413).json({
        error: 'FILE_TOO_LARGE',
        messageAr: 'حجم الصورة كبير — أقصى حجم مسموح بعد الضغط 3 ميجا.',
      });
      return;
    }
    if (isVideo && rawBuf.length > COVER_MAX_VIDEO_BYTES) {
      res.status(413).json({
        error: 'FILE_TOO_LARGE',
        messageAr: 'حجم الفيديو كبير — أقصى حجم مسموح بعد الضغط 12 ميجا.',
      });
      return;
    }

    const durationHeader = envelope?.duration ?? Number(req.headers['x-cover-duration']);
    if (isVideo && Number.isFinite(durationHeader) && durationHeader > COVER_MAX_VIDEO_SECONDS + 0.6) {
      res.status(400).json({
        error: 'VIDEO_TOO_LONG',
        messageAr: `أقصى مدة لفيديو الغلاف ${COVER_MAX_VIDEO_SECONDS} ثواني بس.`,
      });
      return;
    }

    // 1) Mandatory server-side AI safety check BEFORE saving anywhere
    const moderation = await moderateCoverMedia(rawBuf, mediaType, detectedMime, videoFrames);
    if (!moderation.allowed) {
      res.status(422).json({
        error: 'CONTENT_REJECTED',
        verdict: moderation.verdict,
        messageAr: moderation.reasonAr,
      });
      return;
    }

    const ext =
      detectedMime === 'image/png'
        ? 'png'
        : detectedMime === 'image/webp'
          ? 'webp'
          : detectedMime === 'video/webm'
            ? 'webm'
            : detectedMime === 'video/quicktime'
              ? 'mov'
              : isVideo
                ? 'mp4'
                : 'jpg';

    const prevPublicId = String(req.headers['x-previous-public-id'] || '').trim();
    const prevTypeRaw = String(req.headers['x-previous-type'] || '').trim();
    const prevType: 'image' | 'video' = prevTypeRaw === 'video' ? 'video' : 'image';

    // 2A) Built-in server storage (works immediately without any external signup or API keys!)
    if (!cloud) {
      try {
        fs.mkdirSync(LOCAL_COVERS_DIR, { recursive: true });
        const uniqueId = `${getUidHash(authUser.uid)}_${Date.now().toString(36)}_${randomInt(1000, 9999)}`;
        const filename = `${uniqueId}.${ext}`;
        const dest = path.resolve(LOCAL_COVERS_DIR, filename);
        if (!dest.startsWith(LOCAL_COVERS_DIR + path.sep)) {
          res.status(400).json({ error: 'INVALID_PATH', messageAr: 'تعذر حفظ الملف.' });
          return;
        }
        fs.writeFileSync(dest, rawBuf);
        if (prevPublicId) {
          removeLocalCoverFileIfOwned(prevPublicId, authUser.uid);
        }
        res.json({
          coverUrl: `/api/profile-cover/media/${filename}`,
          coverType: mediaType,
          coverPublicId: `local:${filename}`,
          duration: isVideo && Number.isFinite(durationHeader)
            ? Math.min(COVER_MAX_VIDEO_SECONDS, durationHeader)
            : undefined,
        });
        return;
      } catch (err) {
        console.error('Local cover save error:', err);
        res.status(500).json({
          error: 'SAVE_FAILED',
          messageAr: 'تعذر حفظ الغلاف على السيرفر دلوقتي، جرّب تاني.',
        });
        return;
      }
    }

    // 2B) Optional Cloudinary storage when keys are configured in Settings > Secrets
    const folder = `${COVER_FOLDER_PREFIX}/${authUser.uid}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const transformation = isVideo
      ? 'c_limit,w_720,h_720,du_10,q_auto:good,f_mp4,vc_auto'
      : 'c_limit,w_1280,h_800,q_auto:good,f_auto';

    const paramsToSign: Record<string, string | number> = {
      folder,
      timestamp,
      transformation,
    };
    const signature = signCloudinaryParams(paramsToSign, cloud.apiSecret);

    try {
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(rawBuf)], { type: detectedMime }), `cover.${ext}`);
      form.append('api_key', cloud.apiKey);
      form.append('timestamp', String(timestamp));
      form.append('folder', folder);
      form.append('transformation', transformation);
      form.append('signature', signature);

      const uploadResp = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud.cloudName)}/${mediaType}/upload`,
        {
          method: 'POST',
          body: form,
        },
      );

      const uploadJson = (await uploadResp.json()) as {
        secure_url?: string;
        public_id?: string;
        duration?: number;
        error?: { message?: string };
      };

      if (!uploadResp.ok || !uploadJson.secure_url || !uploadJson.public_id) {
        console.error('Cloudinary upload failed:', uploadJson);
        res.status(502).json({
          error: 'UPLOAD_FAILED',
          messageAr: 'تعذر رفع الغلاف على مساحة التخزين دلوقتي، جرّب تاني.',
        });
        return;
      }

      if (!uploadJson.secure_url.startsWith('https://res.cloudinary.com/')) {
        res.status(502).json({
          error: 'INVALID_UPLOAD_URL',
          messageAr: 'تعذر التحقق من رابط الغلاف المرفوع.',
        });
        return;
      }

      // Clean up old cover strictly inside this user's own folder
      if (prevPublicId && prevPublicId !== uploadJson.public_id) {
        if (prevPublicId.startsWith('local:')) {
          removeLocalCoverFileIfOwned(prevPublicId, authUser.uid);
        } else if (prevPublicId.startsWith(`${folder}/`)) {
          void deleteCloudinaryAsset(cloud, prevPublicId, prevType).catch(() => {});
        }
      }

      res.json({
        coverUrl: uploadJson.secure_url,
        coverType: mediaType,
        coverPublicId: uploadJson.public_id,
        duration: typeof uploadJson.duration === 'number' ? Math.min(COVER_MAX_VIDEO_SECONDS, uploadJson.duration) : undefined,
      });
    } catch (err) {
      console.error('Cloudinary upload exception:', err);
      res.status(502).json({
        error: 'UPLOAD_FAILED',
        messageAr: 'حصلت مشكلة في الاتصال بخدمة التخزين، جرّب تاني.',
      });
    }
  },
);

app.post('/api/profile-cover/delete', async (req, res) => {
  const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
  if (!authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', messageAr: 'سجّل دخولك الأول.' });
    return;
  }
  const { publicId, coverType } = (req.body || {}) as { publicId?: string; coverType?: string };
  const expectedPrefix = `${COVER_FOLDER_PREFIX}/${authUser.uid}/`;
  const cleanId = typeof publicId === 'string' ? publicId.trim() : '';

  if (!cleanId) {
    res.json({ ok: true });
    return;
  }

  if (cleanId.startsWith('local:')) {
    const expectedLocalPrefix = `local:${getUidHash(authUser.uid)}_`;
    if (!cleanId.startsWith(expectedLocalPrefix)) {
      res.status(403).json({ error: 'FORBIDDEN', messageAr: 'مش مسموح تمسح غلاف مش بتاعك.' });
      return;
    }
    removeLocalCoverFileIfOwned(cleanId, authUser.uid);
    res.json({ ok: true });
    return;
  }

  if (!cleanId.startsWith(expectedPrefix)) {
    res.status(403).json({ error: 'FORBIDDEN', messageAr: 'مش مسموح تمسح غلاف مش بتاعك.' });
    return;
  }

  const cloud = getCloudinaryConfig();
  if (!cloud) {
    res.json({ ok: true, skippedStorage: true });
    return;
  }

  try {
    const resourceType: 'image' | 'video' = coverType === 'video' ? 'video' : 'image';
    await deleteCloudinaryAsset(cloud, cleanId, resourceType);
  } catch (err) {
    console.error('Cloudinary delete error:', err);
  }
  res.json({ ok: true });
});

// =============================================================================
// SEASONAL EVENTS CONFIGURATION (Africa/Cairo + islamic-umalqura)
// =============================================================================

const SERVER_ADMIN_EMAILS = new Set(['fryfayrtop14@gmail.com', 'aaaassss2017z@gmail.com']);
const SEASONAL_CONFIG_PATH = path.resolve(__dirname, '.data', 'seasonal-config.json');
type ServerSeasonId = 'new_year' | 'ramadan' | 'eid_fitr' | 'eid_adha';
const SERVER_SEASON_IDS: ServerSeasonId[] = ['new_year', 'ramadan', 'eid_fitr', 'eid_adha'];

const SERVER_SEASON_META: Record<
  ServerSeasonId,
  {
    id: ServerSeasonId;
    nameAr: string;
    greetingAr: string;
    dateHintAr: string;
    hasFireworks: boolean;
    hasBalloons: boolean;
    hasLanterns: boolean;
    hasSheep: boolean;
    hasGoldDecor: boolean;
  }
> = {
  new_year: {
    id: 'new_year',
    nameAr: 'رأس السنة',
    greetingAr: 'سنة جديدة سعيدة',
    dateHintAr: '31 ديسمبر – 3 يناير',
    hasFireworks: true,
    hasBalloons: false,
    hasLanterns: false,
    hasSheep: false,
    hasGoldDecor: true,
  },
  ramadan: {
    id: 'ramadan',
    nameAr: 'رمضان',
    greetingAr: 'رمضان كريم',
    dateHintAr: 'شهر رمضان كاملاً',
    hasFireworks: false,
    hasBalloons: false,
    hasLanterns: true,
    hasSheep: false,
    hasGoldDecor: false,
  },
  eid_fitr: {
    id: 'eid_fitr',
    nameAr: 'عيد الفطر',
    greetingAr: 'عيد مبارك',
    dateHintAr: '1 – 3 شوال',
    hasFireworks: true,
    hasBalloons: true,
    hasLanterns: false,
    hasSheep: false,
    hasGoldDecor: false,
  },
  eid_adha: {
    id: 'eid_adha',
    nameAr: 'عيد الأضحى',
    greetingAr: 'عيد مبارك',
    dateHintAr: '10 – 13 ذو الحجة',
    hasFireworks: true,
    hasBalloons: true,
    hasLanterns: false,
    hasSheep: true,
    hasGoldDecor: false,
  },
};

interface ServerSeasonalConfig {
  enabled: boolean;
  dayOffset: number;
  forceEvent: ServerSeasonId | 'none' | null;
  disabledEvents: ServerSeasonId[];
  updatedAt: string;
}

function sanitizeSeasonalConfig(raw: unknown): ServerSeasonalConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const disabledEvents = Array.isArray(obj.disabledEvents)
    ? Array.from(
        new Set(
          obj.disabledEvents.filter(
            (v): v is ServerSeasonId => typeof v === 'string' && SERVER_SEASON_IDS.includes(v as ServerSeasonId),
          ),
        ),
      )
    : [];
  const rawOffset = Number(obj.dayOffset);
  const dayOffset = Number.isFinite(rawOffset) ? Math.max(-3, Math.min(3, Math.round(rawOffset))) : 0;
  const forceEvent =
    obj.forceEvent === 'none'
      ? 'none'
      : typeof obj.forceEvent === 'string' && SERVER_SEASON_IDS.includes(obj.forceEvent as ServerSeasonId)
        ? (obj.forceEvent as ServerSeasonId)
        : null;

  return {
    enabled: obj.enabled !== false,
    dayOffset,
    forceEvent,
    disabledEvents,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
  };
}

function readSeasonalConfig(): ServerSeasonalConfig {
  try {
    if (fs.existsSync(SEASONAL_CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SEASONAL_CONFIG_PATH, 'utf8'));
      return sanitizeSeasonalConfig(parsed);
    }
  } catch {
    // Fallback to defaults
  }
  return sanitizeSeasonalConfig({});
}

function saveSeasonalConfig(cfg: ServerSeasonalConfig) {
  fs.mkdirSync(path.dirname(SEASONAL_CONFIG_PATH), { recursive: true });
  fs.writeFileSync(SEASONAL_CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

function resolveServerSeasonal(cfg: ServerSeasonalConfig, nowDate = new Date()) {
  const getParts = (date: Date, cal: 'gregory' | 'islamic-umalqura') => {
    const fmt = new Intl.DateTimeFormat(
      cal === 'islamic-umalqura' ? 'en-US-u-ca-islamic-umalqura' : 'en-US',
      {
        timeZone: 'Africa/Cairo',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
      },
    );
    const parts = fmt.formatToParts(date);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
    return { year: get('year'), month: get('month'), day: get('day') };
  };

  const shifted = new Date(nowDate.getTime() + cfg.dayOffset * 86_400_000);
  const greg = getParts(shifted, 'gregory');
  const hijri = getParts(shifted, 'islamic-umalqura');
  const pad = (n: number) => String(n).padStart(2, '0');
  const cairoDate = `${greg.year}-${pad(greg.month)}-${pad(greg.day)}`;
  const hijriDate = `${hijri.year}-${pad(hijri.month)}-${pad(hijri.day)}`;

  let activeEvent: ServerSeasonId | null = null;
  if (cfg.enabled && cfg.forceEvent !== 'none') {
    if (cfg.forceEvent) {
      activeEvent = cfg.forceEvent;
    } else if (
      (greg.month === 12 && greg.day === 31) ||
      (greg.month === 1 && greg.day >= 1 && greg.day <= 3)
    ) {
      activeEvent = 'new_year';
    } else if (hijri.month === 9) {
      activeEvent = 'ramadan';
    } else if (hijri.month === 10 && hijri.day >= 1 && hijri.day <= 3) {
      activeEvent = 'eid_fitr';
    } else if (hijri.month === 12 && hijri.day >= 10 && hijri.day <= 13) {
      activeEvent = 'eid_adha';
    }

    if (activeEvent && cfg.disabledEvents.includes(activeEvent)) {
      activeEvent = null;
    }
  }

  return {
    config: cfg,
    activeEvent,
    eventInfo: activeEvent ? SERVER_SEASON_META[activeEvent] : null,
    cairoDate,
    hijriDate,
  };
}

app.get('/api/seasonal-config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const cfg = readSeasonalConfig();
  res.json(resolveServerSeasonal(cfg));
});

app.put('/api/seasonal-config', async (req, res) => {
  const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
  if (!authUser || !authUser.email || !authUser.emailVerified || !SERVER_ADMIN_EMAILS.has(authUser.email)) {
    res.status(403).json({
      error: 'FORBIDDEN',
      messageAr: 'إعدادات المناسبات متاحة للأدمن فقط.',
    });
    return;
  }

  const current = readSeasonalConfig();
  const merged = sanitizeSeasonalConfig({
    ...current,
    ...(req.body && typeof req.body === 'object' ? req.body : {}),
    updatedAt: new Date().toISOString(),
  });

  try {
    saveSeasonalConfig(merged);
  } catch (err) {
    console.error('Failed saving seasonal config:', err);
    res.status(500).json({ error: 'SAVE_FAILED', messageAr: 'تعذر حفظ الإعداد على السيرفر.' });
    return;
  }

  res.setHeader('Cache-Control', 'no-store');
  res.json(resolveServerSeasonal(merged));
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
