import React from 'react';
import { ArrowRight } from 'lucide-react';

const SNAKES_RULES = [
  '100 مربع بيج وأخضر غامق، وكل اللاعبين يبدأوا من بره اللوحة ويدخلوا بأول رمية',
  'أول السلم يطلّعك لفوق، وراس التعبان ينزّلك لديله',
  'رقم 6 يديك رمية كمان',
  'لو رميت 6 تلات مرات ورا بعض دورك يروح عليك',
  'لازم تجيب رقم مظبوط يوصل للمربع 100، ولو أكبر تفضل مكانك',
  'أول واحد يوصل للمربع 100 يكسب اللعبة',
];

const LUDO_RULES = [
  'كل لاعب عنده 4 قطع في بيته (أزرق، أحمر، أخضر، أصفر)',
  'لازم 6 عشان تطلّع قطعة من البيت لبداية الطريق',
  'رقم 6 يديك رمية كمان (و3 مرات 6 ورا بعض دورك يروح)',
  'لو وقفت على قطعة غيرك ترجّعها بيتها وتاخد رمية كمان',
  'مربعات النجمة وبداية كل لون أمان ومينفعش تتاكل فيها',
  'لازم رقم مظبوط للنص، وأول واحد يدخّل الـ4 قطع يكسب',
];

export function GameRulesModal({
  open,
  game,
  onClose,
}: {
  open: boolean;
  game: 'snakes' | 'ludo';
  onClose: () => void;
}) {
  if (!open) return null;
  const rules = game === 'snakes' ? SNAKES_RULES : LUDO_RULES;

  return (
    <div className="fixed inset-0 z-[92] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="snakes-bg w-full max-w-sm rounded-3xl border border-amber-300/35 p-5 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.85)] animate-screen-enter text-white flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between gap-2 mb-5">
          <button
            type="button"
            onClick={onClose}
            aria-label="رجوع"
            className="w-10 h-10 rounded-full bg-white/[0.06] border border-amber-300/20 flex items-center justify-center text-amber-100/90 hover:bg-white/12 transition active:scale-95 shrink-0"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          <h2 className="text-xl font-black text-amber-50 flex-1 text-center">قواعد اللعبة</h2>
          <div className="w-10" />
        </div>

        <div className="space-y-2.5 overflow-y-auto flex-1 pr-0.5 mb-5">
          {rules.map((text, idx) => (
            <div
              key={idx}
              className="flex items-center gap-3 px-3.5 py-3 rounded-2xl bg-white/[0.055] border border-amber-200/18"
            >
              <span className="w-7 h-7 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-black flex items-center justify-center shrink-0 tabular-nums">
                {idx + 1}
              </span>
              <p className="text-xs font-bold text-amber-50/95 leading-relaxed">{text}</p>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full h-13 rounded-2xl snakes-gold-btn text-base font-black transition active:scale-[0.98]"
        >
          فهمت
        </button>
      </div>
    </div>
  );
}
