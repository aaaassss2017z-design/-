export const COVER_MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB
export const COVER_MAX_VIDEO_BYTES = 12 * 1024 * 1024; // 12 MB
export const COVER_MAX_RAW_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB raw input before compression
export const COVER_MAX_RAW_VIDEO_BYTES = 60 * 1024 * 1024; // 60 MB raw input before compression
export const COVER_MAX_VIDEO_SECONDS = 10;

const SAFE_LOCAL_COVER_RE = /^\/api\/profile-cover\/media\/[a-zA-Z0-9_-]{8,96}\.(jpg|png|webp|mp4|webm|mov)$/;
const ENVELOPE_MAGIC = [0x4d, 0x48, 0x43, 0x56]; // "MHCV"

export function isSafeCoverUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  return SAFE_LOCAL_COVER_RE.test(url) || url.startsWith('https://res.cloudinary.com/');
}

function baseMime(mime: string): string {
  return (mime || '').split(';')[0].trim().toLowerCase();
}

function inferKindFromFile(file: File): 'image' | 'video' | 'unknown' {
  const mime = baseMime(file.type);
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';

  const name = (file.name || '').toLowerCase();
  if (/\.(jpe?g|png|webp|heic|heif|gif|bmp)$/.test(name)) return 'image';
  if (/\.(mp4|mov|webm|m4v|3gp|3gpp|mkv)$/.test(name)) return 'video';
  return 'unknown';
}

function inferVideoMime(file: File): string {
  const mime = baseMime(file.type);
  if (mime === 'video/mp4' || mime === 'video/webm' || mime === 'video/quicktime' || mime === 'video/3gpp' || mime === 'video/x-m4v') {
    return mime === 'video/3gpp' || mime === 'video/x-m4v' ? 'video/mp4' : mime;
  }
  const name = (file.name || '').toLowerCase();
  if (name.endsWith('.webm')) return 'video/webm';
  if (name.endsWith('.mov')) return 'video/quicktime';
  return 'video/mp4';
}

export async function compressCoverImage(file: File): Promise<{ blob: Blob; mimeType: string }> {
  if (file.size > COVER_MAX_RAW_IMAGE_BYTES) {
    throw new Error('حجم الصورة كبير جداً — اختار صورة أصغر من 12 ميجا.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      const timeoutId = window.setTimeout(() => reject(new Error('تعذر قراءة الصورة، جرّب صورة تانية.')), 8000);
      el.onload = () => {
        window.clearTimeout(timeoutId);
        resolve(el);
      };
      el.onerror = () => {
        window.clearTimeout(timeoutId);
        reject(new Error('تعذر قراءة الصورة، جرّب صورة تانية.'));
      };
      el.src = objectUrl;
    });

    const maxW = 1280;
    const maxH = 800;
    const scale = Math.min(1, maxW / img.width, maxH / img.height);
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر ضغط الصورة على الجهاز ده.');
    ctx.drawImage(img, 0, 0, width, height);

    const exportBlob = (type: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

    let mimeType = 'image/webp';
    let quality = 0.82;
    let blob = await exportBlob(mimeType, quality);
    if (!blob || blob.type !== 'image/webp') {
      mimeType = 'image/jpeg';
      blob = await exportBlob(mimeType, quality);
    }
    while (blob && blob.size > COVER_MAX_IMAGE_BYTES && quality > 0.4) {
      quality -= 0.12;
      blob = await exportBlob(mimeType, quality);
    }
    if (!blob) throw new Error('تعذر ضغط الصورة.');
    if (blob.size > COVER_MAX_IMAGE_BYTES) {
      throw new Error('الصورة لسه أكبر من 3 ميجا بعد الضغط، جرّب صورة تانية.');
    }
    return { blob, mimeType };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function waitForVideoMetadata(video: HTMLVideoElement, timeoutMs = 8000): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('تعذر قراءة الفيديو على الجهاز ده — جرّب فيديو MP4 أقصر.'));
    }, timeoutMs);

    const cleanup = () => {
      window.clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onerror = null;
    };

    video.onloadedmetadata = () => {
      cleanup();
      resolve();
    };
    video.onerror = () => {
      cleanup();
      reject(new Error('تعذر قراءة الفيديو — جرّب صيغة MP4 أو WebM.'));
    };
  });

  let dur = Number(video.duration);
  // Recorded WebM files on mobile Chrome often report Infinity until seeked once
  if (!Number.isFinite(dur) || dur <= 0) {
    dur = await new Promise<number>((resolve) => {
      const fallbackTimer = window.setTimeout(() => resolve(0), 2500);
      const onDurationChange = () => {
        const d = Number(video.duration);
        if (Number.isFinite(d) && d > 0) {
          window.clearTimeout(fallbackTimer);
          video.removeEventListener('durationchange', onDurationChange);
          video.removeEventListener('timeupdate', onTimeUpdate);
          try {
            video.currentTime = 0;
          } catch {
            // ignore
          }
          resolve(d);
        }
      };
      const onTimeUpdate = () => onDurationChange();
      video.addEventListener('durationchange', onDurationChange);
      video.addEventListener('timeupdate', onTimeUpdate);
      try {
        video.currentTime = 1e9;
      } catch {
        window.clearTimeout(fallbackTimer);
        video.removeEventListener('durationchange', onDurationChange);
        video.removeEventListener('timeupdate', onTimeUpdate);
        resolve(0);
      }
    });
  }

  return dur;
}

export async function readVideoDuration(file: Blob): Promise<number> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;
  video.src = objectUrl;
  try {
    const dur = await waitForVideoMetadata(video);
    if (!Number.isFinite(dur) || dur <= 0) {
      return 0;
    }
    return dur;
  } finally {
    video.src = '';
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Extracts up to 3 small JPEG moderation frames (15%, 50%, 85%) from a video blob
 * so the server can run fast, reliable AI safety checks across all mobile codecs.
 */
async function extractModerationFrames(videoBlob: Blob, durationSec: number): Promise<string[]> {
  const objectUrl = URL.createObjectURL(videoBlob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.src = objectUrl;

  try {
    await waitForVideoMetadata(video, 8000);
    const width = video.videoWidth || 320;
    const height = video.videoHeight || 240;
    const maxDim = 480;
    const scale = Math.min(1, maxDim / Math.max(1, width), maxDim / Math.max(1, height));
    const cw = Math.max(2, Math.round(width * scale));
    const ch = Math.max(2, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];

    const effectiveDur = Math.max(0.4, Math.min(durationSec || video.duration || 1, COVER_MAX_VIDEO_SECONDS));
    const points = effectiveDur < 1.2 ? [0.1] : [effectiveDur * 0.15, effectiveDur * 0.5, effectiveDur * 0.85];
    const frames: string[] = [];

    for (const targetTime of points) {
      const clamped = Math.max(0, Math.min(targetTime, Math.max(0, effectiveDur - 0.05)));
      const seekOk = await new Promise<boolean>((resolve) => {
        const timer = window.setTimeout(() => {
          video.onseeked = null;
          resolve(false);
        }, 3000);
        video.onseeked = () => {
          window.clearTimeout(timer);
          video.onseeked = null;
          resolve(true);
        };
        try {
          video.currentTime = clamped;
        } catch {
          window.clearTimeout(timer);
          resolve(false);
        }
      });

      if (!seekOk && frames.length > 0) continue;
      try {
        ctx.drawImage(video, 0, 0, cw, ch);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
        const base64 = dataUrl.split(',')[1];
        if (base64 && base64.length > 100 && base64.length < 260_000) {
          frames.push(base64);
        }
      } catch {
        // Skip unreadable frame
      }
    }

    return frames;
  } catch {
    return [];
  } finally {
    video.pause();
    video.src = '';
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

async function compressVideoIfPossible(file: File, maxSeconds: number): Promise<{ blob: Blob; mimeType: string }> {
  const cleanMime = inferVideoMime(file);
  const directSupported =
    cleanMime === 'video/mp4' || cleanMime === 'video/webm' || cleanMime === 'video/quicktime';

  // Keep original stream when already within the 12 MB cap so mobile uploads never break
  if (directSupported && file.size <= COVER_MAX_VIDEO_BYTES) {
    return { blob: file, mimeType: cleanMime };
  }

  // Fallback client re-encoding via canvas + MediaRecorder only when > 12 MB
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('حجم الفيديو كبير جداً — اختار فيديو أصغر من 12 ميجا.');
  }

  const candidateTypes = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  const chosenMime = candidateTypes.find((t) => {
    try {
      return MediaRecorder.isTypeSupported(t);
    } catch {
      return false;
    }
  });
  if (!chosenMime) {
    throw new Error('حجم الفيديو أكبر من الحد المسموح (12 ميجا).');
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.playsInline = true;
  video.muted = true;

  try {
    await waitForVideoMetadata(video, 8000);
    const maxDim = 640;
    const scale = Math.min(1, maxDim / Math.max(1, video.videoWidth || 640), maxDim / Math.max(1, video.videoHeight || 480));
    const width = Math.max(2, Math.round(((video.videoWidth || 640) * scale) / 2) * 2);
    const height = Math.max(2, Math.round(((video.videoHeight || 480) * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function') {
      throw new Error('تعذر ضغط الفيديو على الجهاز ده — اختار فيديو أصغر من 12 ميجا.');
    }

    const canvasStream = canvas.captureStream(24);
    const recorder = new MediaRecorder(canvasStream, {
      mimeType: chosenMime,
      videoBitsPerSecond: 1_100_000,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const targetMs = Math.min(maxSeconds, Math.max(0.5, video.duration || maxSeconds)) * 1000;
    let rafId = 0;

    const done = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: baseMime(chosenMime) }));
      recorder.onerror = () => reject(new Error('تعذر ضغط الفيديو.'));
    });

    recorder.start(250);
    await video.play();
    const startTs = performance.now();

    const drawLoop = () => {
      if (video.ended || video.paused || performance.now() - startTs >= targetMs) {
        if (recorder.state !== 'inactive') recorder.stop();
        video.pause();
        return;
      }
      ctx.drawImage(video, 0, 0, width, height);
      rafId = requestAnimationFrame(drawLoop);
    };
    rafId = requestAnimationFrame(drawLoop);

    const outBlob = await done;
    cancelAnimationFrame(rafId);

    if (outBlob.size > COVER_MAX_VIDEO_BYTES) {
      throw new Error('الفيديو لسه أكبر من 12 ميجا بعد الضغط — اختار فيديو أقصر أو أقل دقة.');
    }
    return { blob: outBlob, mimeType: baseMime(chosenMime) };
  } finally {
    video.pause();
    video.src = '';
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export async function prepareCoverFile(file: File): Promise<{
  mediaType: 'image' | 'video';
  blob: Blob;
  mimeType: string;
  duration?: number;
  frames?: string[];
}> {
  const kind = inferKindFromFile(file);

  if (kind === 'image') {
    const { blob, mimeType } = await compressCoverImage(file);
    return { mediaType: 'image', blob, mimeType };
  }

  if (kind === 'video') {
    if (file.size > COVER_MAX_RAW_VIDEO_BYTES) {
      throw new Error('حجم الفيديو كبير جداً — اختار فيديو أصغر من 60 ميجا.');
    }
    const duration = await readVideoDuration(file);
    if (duration > 0 && duration > COVER_MAX_VIDEO_SECONDS + 0.5) {
      throw new Error(`الفيديو لازم يكون ${COVER_MAX_VIDEO_SECONDS} ثواني أو أقل.`);
    }
    const { blob, mimeType } = await compressVideoIfPossible(file, COVER_MAX_VIDEO_SECONDS);
    let frames: string[] = [];
    try {
      frames = await extractModerationFrames(blob, duration > 0 ? duration : COVER_MAX_VIDEO_SECONDS);
    } catch {
      frames = [];
    }
    return {
      mediaType: 'video',
      blob,
      mimeType,
      duration: duration > 0 ? duration : undefined,
      frames,
    };
  }

  throw new Error('اختار صورة أو فيديو فقط (JPG / PNG / MP4 / WebM).');
}

function buildVideoEnvelope(
  videoBytes: Uint8Array,
  meta: { duration?: number; mimeType: string; frames: string[] },
): Blob {
  const encoder = new TextEncoder();
  const metaBytes = encoder.encode(JSON.stringify(meta));
  const totalLen = 4 + 4 + metaBytes.byteLength + videoBytes.byteLength;
  const out = new Uint8Array(totalLen);
  out.set(ENVELOPE_MAGIC, 0);
  const view = new DataView(out.buffer);
  view.setUint32(4, metaBytes.byteLength, false);
  out.set(metaBytes, 8);
  out.set(videoBytes, 8 + metaBytes.byteLength);
  return new Blob([out], { type: 'application/octet-stream' });
}

export async function uploadProfileCoverToServer(params: {
  idToken: string;
  blob: Blob;
  mimeType: string;
  duration?: number;
  frames?: string[];
  previousPublicId?: string;
  previousType?: 'image' | 'video';
}): Promise<{
  coverUrl: string;
  coverType: 'image' | 'video';
  coverPublicId: string;
  duration?: number;
}> {
  const cleanMime = baseMime(params.mimeType) || 'application/octet-stream';
  const useEnvelope = Array.isArray(params.frames) && params.frames.length > 0 && cleanMime.startsWith('video/');

  const headers: Record<string, string> = {
    Authorization: `Bearer ${params.idToken}`,
    'Content-Type': useEnvelope ? 'application/octet-stream' : cleanMime,
  };
  if (typeof params.duration === 'number') {
    headers['X-Cover-Duration'] = String(params.duration.toFixed(2));
  }
  if (params.previousPublicId) {
    headers['X-Previous-Public-Id'] = params.previousPublicId;
  }
  if (params.previousType) {
    headers['X-Previous-Type'] = params.previousType;
  }

  let body: Blob = params.blob;
  if (useEnvelope) {
    const rawArr = new Uint8Array(await params.blob.arrayBuffer());
    body = buildVideoEnvelope(rawArr, {
      duration: params.duration,
      mimeType: cleanMime,
      frames: params.frames || [],
    });
  }

  const resp = await fetch('/api/profile-cover/upload', {
    method: 'POST',
    headers,
    body,
  });

  const data = (await resp.json().catch(() => ({}))) as {
    coverUrl?: string;
    coverType?: 'image' | 'video';
    coverPublicId?: string;
    duration?: number;
    messageAr?: string;
  };

  if (!resp.ok || !data.coverUrl || !data.coverType || !data.coverPublicId) {
    throw new Error(data.messageAr || 'تعذر رفع الغلاف دلوقتي، جرّب تاني.');
  }
  if (!isSafeCoverUrl(data.coverUrl)) {
    throw new Error('تم استلام رابط غير موثوق للغلاف.');
  }

  return {
    coverUrl: data.coverUrl,
    coverType: data.coverType,
    coverPublicId: data.coverPublicId,
    duration: data.duration,
  };
}

export async function deleteProfileCoverOnServer(params: {
  idToken: string;
  publicId?: string;
  coverType?: 'image' | 'video';
}): Promise<void> {
  if (!params.publicId) return;
  await fetch('/api/profile-cover/delete', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      publicId: params.publicId,
      coverType: params.coverType || 'image',
    }),
  }).catch(() => {});
}
