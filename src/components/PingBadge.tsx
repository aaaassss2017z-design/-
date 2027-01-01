import React from 'react';

/**
 * Tiny, unobtrusive network ping badge displayed next to every online camera tile.
 * Green (<90ms), Amber (90-179ms), Rose (>=180ms), Slate (measuring).
 */
export function PingBadge({ pingMs }: { pingMs?: number | null }) {
  const valid = typeof pingMs === 'number' && Number.isFinite(pingMs) && pingMs > 0;
  const rounded = valid ? Math.min(999, Math.round(pingMs!)) : null;

  const tier: 'good' | 'mid' | 'bad' | 'unknown' = !valid
    ? 'unknown'
    : rounded! < 90
      ? 'good'
      : rounded! < 180
        ? 'mid'
        : 'bad';

  const barColor =
    tier === 'good'
      ? 'bg-emerald-400'
      : tier === 'mid'
        ? 'bg-amber-400'
        : tier === 'bad'
          ? 'bg-rose-400'
          : 'bg-white/40';

  const textColor =
    tier === 'good'
      ? 'text-emerald-200'
      : tier === 'mid'
        ? 'text-amber-200'
        : tier === 'bad'
          ? 'text-rose-200'
          : 'text-white/60';

  const activeBars = tier === 'good' ? 3 : tier === 'mid' ? 2 : tier === 'bad' ? 1 : 0;

  return (
    <span
      dir="ltr"
      title={valid ? `البنج: ${rounded}ms` : 'جاري قياس البنج...'}
      className="inline-flex items-center gap-[3px] px-1.5 py-[2px] rounded-full bg-black/60 backdrop-blur-sm border border-white/12 leading-none select-none pointer-events-none"
    >
      <span className="inline-flex items-end gap-[1.5px] h-[8px]" aria-hidden="true">
        {[1, 2, 3].map((b) => (
          <span
            key={b}
            className={`w-[2px] rounded-[1px] ${b <= activeBars ? barColor : 'bg-white/20'}`}
            style={{ height: b === 1 ? '3px' : b === 2 ? '5.5px' : '8px' }}
          />
        ))}
      </span>
      <span className={`text-[8.5px] font-extrabold tabular-nums tracking-tight ${textColor}`}>
        {valid ? `${rounded}ms` : '--'}
      </span>
    </span>
  );
}
