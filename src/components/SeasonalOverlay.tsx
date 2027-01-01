import React from 'react';
import { X, Sparkles } from 'lucide-react';
import { SEASON_META, SeasonId } from '../utils/seasonal';

interface FireworkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  radius: number;
  color: string;
}

function playSoftFireworkPop() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.14);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.032));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.13);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.15);
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 300);
  } catch {
    // Autoplay blocked or unsupported — safe silent fallback
  }
}

function OrnateLantern({ color = '#FBBF24', delay = '0s', scale = 1 }: { color?: string; delay?: string; scale?: number }) {
  return (
    <div
      className="season-lantern flex flex-col items-center"
      style={{ animationDelay: delay, transform: `scale(${scale})`, transformOrigin: 'top center' }}
    >
      <div className="w-[1.5px] h-6 bg-amber-300/70" />
      <svg width="26" height="40" viewBox="0 0 26 40" fill="none" aria-hidden="true">
        <path d="M13 1L18 7H8L13 1Z" fill={color} opacity="0.95" />
        <rect x="6" y="7" width="14" height="3" rx="1.5" fill="#FDE68A" />
        <path d="M7 10H19L22 21L17 31H9L4 21L7 10Z" fill="#2A1845" fillOpacity="0.88" stroke={color} strokeWidth="1.6" />
        <ellipse cx="13" cy="20.5" rx="4.5" ry="6.5" fill="#FEF08A" opacity="0.82" />
        <ellipse cx="13" cy="20.5" rx="2.3" ry="3.6" fill="#FFFFFF" opacity="0.7" />
        <path d="M9 31H17L15 35H11L9 31Z" fill={color} />
        <line x1="13" y1="35" x2="13" y2="39" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function CuteEidSheep() {
  return (
    <svg width="34" height="30" viewBox="0 0 44 38" fill="none" className="season-sheep shrink-0" aria-hidden="true">
      {/* Legs */}
      <rect x="13" y="29" width="4" height="7" rx="2" fill="#3B2B23" />
      <rect x="24" y="29" width="4" height="7" rx="2" fill="#3B2B23" />
      {/* Fluffy wool body */}
      <circle cx="15" cy="21" r="8" fill="#FFFBEB" />
      <circle cx="23" cy="18" r="9.5" fill="#FEF3C7" />
      <circle cx="28" cy="23" r="7.5" fill="#FFFBEB" />
      <circle cx="19" cy="25" r="7.5" fill="#FEF9C3" />
      {/* Tail */}
      <circle cx="7" cy="21" r="3.5" fill="#FFFBEB" />
      {/* Collar + golden crescent tag */}
      <path d="M26 22C29 24.5 32.5 24 35 22" stroke="#BE123C" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="31" cy="25.5" r="2.2" fill="#FBBF24" />
      {/* Head */}
      <ellipse cx="33.5" cy="18" rx="6.5" ry="5.5" fill="#4A3429" />
      {/* Cute ears */}
      <ellipse cx="27.5" cy="16" rx="3.4" ry="1.8" transform="rotate(-24 27.5 16)" fill="#3B2B23" />
      <ellipse cx="38.5" cy="15.5" rx="3.2" ry="1.7" transform="rotate(24 38.5 15.5)" fill="#3B2B23" />
      {/* Wool tuft on head */}
      <circle cx="32.5" cy="13.2" r="2.8" fill="#FFFBEB" />
      <circle cx="35.5" cy="13.4" r="2.5" fill="#FEF3C7" />
      {/* Friendly eyes & smile */}
      <circle cx="32" cy="17.8" r="1.1" fill="#FFFFFF" />
      <circle cx="35.8" cy="17.8" r="1.1" fill="#FFFFFF" />
      <path d="M32.4 20.6C33.4 21.6 34.8 21.6 35.6 20.6" stroke="#FDE68A" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

const BALLOONS = [
  { side: 'left', offset: '3%', color: '#FF3D81', dur: '12s', delay: '0s', size: 28 },
  { side: 'right', offset: '4%', color: '#FBBF24', dur: '13.5s', delay: '2s', size: 30 },
  { side: 'left', offset: '9%', color: '#22B8CF', dur: '14s', delay: '5s', size: 24 },
  { side: 'right', offset: '10%', color: '#A855F7', dur: '11.5s', delay: '7s', size: 26 },
  { side: 'left', offset: '2%', color: '#34D399', dur: '15s', delay: '9s', size: 22 },
];

export function SeasonalOverlay({
  season,
  enabled,
  muted,
  isHomeScreen,
  isGameplayScreen,
}: {
  season: SeasonId | null;
  enabled: boolean;
  muted: boolean;
  isHomeScreen: boolean;
  isGameplayScreen: boolean;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [fireworksActive, setFireworksActive] = React.useState(false);
  const [bannerDismissedFor, setBannerDismissedFor] = React.useState<string | null>(null);
  const mutedRef = React.useRef(muted);

  React.useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const meta = season ? SEASON_META[season] : null;
  const activeFireworks = Boolean(enabled && meta?.hasFireworks && !isGameplayScreen);

  // Trigger a lightweight ~5.5s fireworks burst on app open or when season changes
  React.useEffect(() => {
    if (!activeFireworks || !season) {
      setFireworksActive(false);
      return;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    setFireworksActive(true);
    const stopTimer = window.setTimeout(() => {
      setFireworksActive(false);
    }, 5600);
    return () => window.clearTimeout(stopTimer);
  }, [activeFireworks, season]);

  React.useEffect(() => {
    if (!fireworksActive || !meta) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = window.innerWidth;
    let h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.scale(dpr, dpr);

    const onResize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    window.addEventListener('resize', onResize);

    const palette =
      season === 'new_year'
        ? ['#FDE047', '#F59E0B', '#FEF3C7', '#FFFFFF', '#FF6B9E']
        : ['#FF3D81', '#FBBF24', '#34D399', '#38BDF8', '#C084FC', '#FFFFFF'];

    let particles: FireworkParticle[] = [];
    const spawnBurst = (cx: number, cy: number, count = 20) => {
      if (particles.length > 85) return;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.28;
        const speed = 1.4 + Math.random() * 2.8;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.6,
          alpha: 1,
          decay: 0.015 + Math.random() * 0.012,
          radius: 1.8 + Math.random() * 1.6,
          color: palette[Math.floor(Math.random() * palette.length)],
        });
      }
      if (!mutedRef.current) {
        playSoftFireworkPop();
      }
    };

    const burstSchedule = [
      window.setTimeout(() => spawnBurst(w * 0.24, h * 0.2, 18), 180),
      window.setTimeout(() => spawnBurst(w * 0.76, h * 0.18, 18), 650),
      window.setTimeout(() => spawnBurst(w * 0.5, h * 0.14, 22), 1400),
      window.setTimeout(() => spawnBurst(w * 0.3, h * 0.24, 16), 2400),
      window.setTimeout(() => spawnBurst(w * 0.72, h * 0.22, 16), 3200),
    ];

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, w, h);
      particles = particles.filter((p) => p.alpha > 0.03);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.04;
        p.alpha -= p.decay;
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);

    return () => {
      burstSchedule.forEach((id) => window.clearTimeout(id));
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      ctx.clearRect(0, 0, w, h);
    };
  }, [fireworksActive, meta, season]);

  if (!enabled || !season || !meta) return null;

  const tintBg =
    season === 'new_year'
      ? 'radial-gradient(ellipse 75% 40% at 50% 0%, rgba(251, 191, 36, 0.18), transparent 65%)'
      : season === 'ramadan'
        ? 'radial-gradient(ellipse 80% 45% at 50% 0%, rgba(251, 191, 36, 0.16), transparent 62%), radial-gradient(ellipse 70% 50% at 50% 100%, rgba(15, 23, 66, 0.35), transparent 65%)'
        : 'radial-gradient(ellipse 75% 38% at 50% 0%, rgba(251, 191, 36, 0.14), transparent 62%), radial-gradient(ellipse 60% 40% at 15% 15%, rgba(255, 61, 129, 0.12), transparent 60%)';

  const showGreeting = isHomeScreen && bannerDismissedFor !== season;

  return (
    <>
      {/* Subtle atmospheric glow (never blocks clicks) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1]"
        style={{ background: tintBg }}
      />

      {/* Lightweight opening fireworks burst canvas */}
      {fireworksActive && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[65] w-full h-full"
        />
      )}

      {/* Edge & top festive decorations (hidden during active gameplay screens) */}
      {!isGameplayScreen && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[40] overflow-hidden">
          {/* New Year Golden String Lights & Twinkles */}
          {meta.hasGoldDecor && (
            <>
              <svg
                className="absolute top-0 left-0 right-0 w-full h-12 opacity-85"
                viewBox="0 0 400 44"
                preserveAspectRatio="none"
              >
                <path
                  d="M0,4 Q65,24 135,5 Q200,20 265,5 Q335,24 400,4"
                  stroke="#F59E0B"
                  strokeWidth="1.2"
                  fill="none"
                  opacity="0.7"
                />
              </svg>
              {[8, 22, 36, 64, 78, 92].map((pct, i) => (
                <span
                  key={pct}
                  className="season-twinkle absolute rounded-full"
                  style={{
                    left: `${pct}%`,
                    top: i % 2 === 0 ? '8px' : '15px',
                    width: '6px',
                    height: '6px',
                    backgroundColor: i % 2 === 0 ? '#FDE047' : '#FEF9C3',
                    boxShadow: '0 0 10px 2px rgba(251,191,36,0.75)',
                    ['--twinkle-dur' as string]: `${2.2 + (i % 3) * 0.6}s`,
                    ['--twinkle-delay' as string]: `${i * 0.35}s`,
                  }}
                />
              ))}
            </>
          )}

          {/* Ramadan Crescent, Stars & Hanging Lanterns */}
          {meta.hasLanterns && (
            <>
              <div className="absolute top-0 right-3 flex items-start gap-2 opacity-90">
                <OrnateLantern color="#FBBF24" delay="0s" scale={0.86} />
                <div className="-mt-1 hidden sm:block">
                  <OrnateLantern color="#F59E0B" delay="1.2s" scale={0.72} />
                </div>
              </div>
              <div className="absolute top-0 left-3 flex items-start gap-2 opacity-90">
                <svg width="30" height="30" viewBox="0 0 32 32" fill="none" className="mt-2.5 season-twinkle" style={{ ['--twinkle-dur' as string]: '4s' }}>
                  <path
                    d="M21.5 22.8A9.5 9.5 0 0 1 11.4 7.5a9.8 9.8 0 1 0 12.1 14.3c-.6.4-1.3.7-2 1Z"
                    fill="#FDE047"
                  />
                  <circle cx="23.5" cy="9.5" r="1.4" fill="#FEF9C3" />
                </svg>
                <OrnateLantern color="#FDE047" delay="0.8s" scale={0.78} />
              </div>
            </>
          )}

          {/* Eid Floating Balloons along outer edges */}
          {meta.hasBalloons &&
            BALLOONS.map((b, i) => (
              <svg
                key={i}
                width={b.size}
                height={b.size * 1.45}
                viewBox="0 0 28 40"
                fill="none"
                className="season-balloon absolute bottom-[-40px] opacity-0"
                style={{
                  [b.side]: b.offset,
                  ['--balloon-dur' as string]: b.dur,
                  ['--balloon-delay' as string]: b.delay,
                }}
              >
                <ellipse cx="14" cy="13" rx="10.5" ry="12" fill={b.color} fillOpacity="0.82" />
                <ellipse cx="10.5" cy="9" rx="2.6" ry="4" transform="rotate(-18 10.5 9)" fill="#FFFFFF" fillOpacity="0.45" />
                <path d="M12.5 25L14 27.5L15.5 25H12.5Z" fill={b.color} />
                <path d="M14 27.5Q16 32 13 38" stroke="rgba(255,255,255,0.45)" strokeWidth="1" fill="none" />
              </svg>
            ))}
        </div>
      )}

      {/* Compact dismissible greeting badge on Home screen (doesn't overlap buttons) */}
      {showGreeting && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[50] pointer-events-auto animate-screen-enter lg:left-[calc(50%-9rem)]">
          <div
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full backdrop-blur-xl border shadow-xl text-xs font-black ${
              season === 'new_year'
                ? 'bg-[#1D1206]/90 border-amber-400/55 text-amber-200'
                : season === 'ramadan'
                  ? 'bg-[#131234]/92 border-amber-300/50 text-amber-100'
                  : 'bg-[#1E0F38]/92 border-[#FBBF24]/50 text-amber-100'
            }`}
          >
            {meta.hasSheep ? (
              <CuteEidSheep />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            )}
            <span className="whitespace-nowrap">{meta.greetingAr}</span>
            <button
              type="button"
              onClick={() => setBannerDismissedFor(season)}
              aria-label="إخفاء التهنئة"
              className="w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/75 hover:text-white transition"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
