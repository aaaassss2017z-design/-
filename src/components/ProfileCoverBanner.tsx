import React from 'react';
import {
  ArrowRight,
  Camera,
  Flag,
  Image as ImageIcon,
  Loader2,
  Settings,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { isSafeCoverUrl } from '../utils/coverMedia';

export function ProfileCoverBanner({
  title,
  coverUrl,
  coverType,
  canEdit = false,
  statusText,
  onPickFile,
  onRemoveCover,
  onReportCover,
  onBack,
  onOpenSettings,
}: {
  title: string;
  coverUrl?: string;
  coverType?: 'image' | 'video';
  canEdit?: boolean;
  statusText?: string | null;
  onPickFile?: (file: File) => void;
  onRemoveCover?: () => void;
  onReportCover?: () => void;
  onBack: () => void;
  onOpenSettings: () => void;
}) {
  const [muted, setMuted] = React.useState(true);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [mediaFailed, setMediaFailed] = React.useState(false);

  const galleryInputRef = React.useRef<HTMLInputElement | null>(null);
  const photoCamRef = React.useRef<HTMLInputElement | null>(null);
  const videoCamRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);

  const hasValidCover = Boolean(coverUrl && isSafeCoverUrl(coverUrl) && !mediaFailed);
  const isVideo = hasValidCover && coverType === 'video';

  React.useEffect(() => {
    setMediaFailed(false);
    setMuted(true);
  }, [coverUrl, coverType]);

  React.useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
      if (!muted) {
        videoRef.current.play().catch(() => {});
      }
    }
  }, [muted]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setMenuOpen(false);
    if (file && onPickFile) {
      onPickFile(file);
    }
  };

  return (
    <>
      <div
        className="relative h-44 rounded-b-[32px] overflow-hidden shrink-0"
        style={{
          background: 'linear-gradient(135deg, #FF3D81 0%, #B84CF2 52%, #5D7DF8 100%)',
        }}
      >
        {/* Background Media (image or looping muted video, object-cover so zero stretching) */}
        {hasValidCover && isVideo && (
          <video
            ref={videoRef}
            src={coverUrl}
            autoPlay
            loop
            muted={muted}
            playsInline
            preload="auto"
            onError={() => setMediaFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        {hasValidCover && !isVideo && (
          <img
            src={coverUrl}
            alt="غلاف البروفايل"
            onError={() => setMediaFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}

        {/* Readability scrim so Back/Title/Settings stay clear over any image or video */}
        {hasValidCover && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/15 to-black/55 pointer-events-none"
          />
        )}

        {/* Top Navigation Row */}
        <div className="relative z-20 flex items-center justify-between px-4 pt-4">
          <button
            type="button"
            onClick={onBack}
            aria-label="رجوع"
            className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center text-white transition active:scale-95 ${
              hasValidCover
                ? 'bg-black/40 border border-white/20 hover:bg-black/55'
                : 'bg-white/18 hover:bg-white/25'
            }`}
          >
            <ArrowRight className="w-5 h-5" />
          </button>

          <h1 className="text-xl font-black text-white tracking-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]">
            {title}
          </h1>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="الإعدادات"
            className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center text-white transition active:scale-95 ${
              hasValidCover
                ? 'bg-black/40 border border-white/20 hover:bg-black/55'
                : 'bg-white/18 hover:bg-white/25'
            }`}
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>

        {/* Sound Toggle for Video Cover (starts muted by default) */}
        {isVideo && (
          <button
            type="button"
            onClick={() => setMuted((prev) => !prev)}
            aria-label={muted ? 'تشغيل صوت الغلاف' : 'كتم صوت الغلاف'}
            className="absolute bottom-3 left-4 z-20 w-9 h-9 rounded-full bg-black/45 backdrop-blur-md border border-white/25 flex items-center justify-center text-white hover:bg-black/65 transition active:scale-95"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        )}

        {/* Owner-Only Camera Button */}
        {canEdit && onPickFile && (
          <button
            type="button"
            disabled={Boolean(statusText)}
            onClick={() => setMenuOpen(true)}
            aria-label={hasValidCover ? 'تغيير أو حذف الغلاف' : 'إضافة غلاف'}
            className="absolute bottom-3 right-4 z-20 w-9 h-9 rounded-full bg-black/45 backdrop-blur-md border border-white/25 flex items-center justify-center text-white hover:bg-black/65 transition active:scale-95 disabled:opacity-60"
          >
            {statusText ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Camera className="w-4 h-4" />
            )}
          </button>
        )}

        {/* Viewer-Only Report Cover Button */}
        {!canEdit && hasValidCover && onReportCover && (
          <button
            type="button"
            onClick={onReportCover}
            aria-label="إبلاغ عن الغلاف"
            title="إبلاغ عن الغلاف"
            className="absolute bottom-3 right-4 z-20 h-8 px-2.5 rounded-full bg-black/45 backdrop-blur-md border border-white/25 flex items-center gap-1 text-[11px] font-bold text-white/95 hover:bg-rose-600/75 transition active:scale-95"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>إبلاغ</span>
          </button>
        )}

        {/* Upload / AI Moderation Status Overlay */}
        {statusText && (
          <div className="absolute inset-0 z-30 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center gap-2 px-4 text-center">
            <Loader2 className="w-6 h-6 text-white animate-spin" />
            <p className="text-xs font-extrabold text-white">{statusText}</p>
          </div>
        )}

        {/* Hidden Owner File Inputs */}
        {canEdit && onPickFile && (
          <>
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleFileInput}
              className="hidden"
            />
            <input
              ref={photoCamRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileInput}
              className="hidden"
            />
            <input
              ref={videoCamRef}
              type="file"
              accept="video/*"
              capture="environment"
              onChange={handleFileInput}
              className="hidden"
            />
          </>
        )}
      </div>

      {/* Owner Action Sheet (Add / Change / Delete) */}
      {canEdit && menuOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          onClick={() => setMenuOpen(false)}
          dir="rtl"
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#1A0D2E] border border-white/15 p-4 space-y-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1 pb-2 border-b border-white/10">
              <h3 className="text-sm font-black text-white">
                {hasValidCover ? 'تعديل غلاف البروفايل' : 'إضافة غلاف للبروفايل'}
              </h3>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="إغلاق"
                className="w-8 h-8 rounded-full bg-white/8 flex items-center justify-center text-white/75 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="w-full h-12 px-4 rounded-2xl bg-white/8 hover:bg-white/14 flex items-center gap-3 text-sm font-extrabold text-white transition active:scale-[0.99]"
            >
              <ImageIcon className="w-4 h-4 text-[#FF7AB0]" />
              <span>صورة أو فيديو من المعرض</span>
            </button>

            <button
              type="button"
              onClick={() => photoCamRef.current?.click()}
              className="w-full h-12 px-4 rounded-2xl bg-white/8 hover:bg-white/14 flex items-center gap-3 text-sm font-extrabold text-white transition active:scale-[0.99]"
            >
              <Camera className="w-4 h-4 text-[#60A5FA]" />
              <span>تصوير صورة بالكاميرا</span>
            </button>

            <button
              type="button"
              onClick={() => videoCamRef.current?.click()}
              className="w-full h-12 px-4 rounded-2xl bg-white/8 hover:bg-white/14 flex items-center gap-3 text-sm font-extrabold text-white transition active:scale-[0.99]"
            >
              <Video className="w-4 h-4 text-[#A78BFA]" />
              <span>تسجيل فيديو (حد أقصى 10 ثواني)</span>
            </button>

            {hasValidCover && onRemoveCover && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onRemoveCover();
                }}
                className="w-full h-12 px-4 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 flex items-center gap-3 text-sm font-extrabold text-rose-300 transition active:scale-[0.99]"
              >
                <Trash2 className="w-4 h-4" />
                <span>حذف الغلاف</span>
              </button>
            )}

            <p className="text-[11px] text-white/50 text-center pt-1 leading-relaxed">
              بيتم ضغط الملف وفحصه بالذكاء الاصطناعي قبل النشر.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
