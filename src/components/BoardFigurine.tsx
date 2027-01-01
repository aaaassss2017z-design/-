import React from 'react';

function shadeHex(hex: string, percent: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + Math.round((255 * percent) / 100)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + Math.round((255 * percent) / 100)));
  const b = Math.min(255, Math.max(0, (num & 255) + Math.round((255 * percent) / 100)));
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Realistic luxury weighted board-game pin token (lacquered enamel + brushed gold brass rings).
 * Clean classic tabletop aesthetic — no cartoonish shapes or clutter.
 */
export function BoardFigurine({
  color,
  size = 28,
  activeTurn = false,
  selectable = false,
  finished = false,
}: {
  color: string;
  size?: number;
  activeTurn?: boolean;
  selectable?: boolean;
  finished?: boolean;
  label?: string;
}) {
  const uid = React.useId().replace(/:/g, '');
  const hi = shadeHex(color, 44);
  const mid = color;
  const low = shadeHex(color, -42);
  const deep = shadeHex(color, -72);
  const height = Math.round(size * 1.38);

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${
        selectable ? 'cursor-pointer ludo-piece-glow' : ''
      }`}
      style={{ width: size, height }}
    >
      {/* Subtle golden glow disk beneath active/selectable token */}
      {(selectable || activeTurn) && (
        <span
          aria-hidden="true"
          className={`absolute bottom-[0px] left-1/2 -translate-x-1/2 rounded-full pointer-events-none ${
            selectable ? 'animate-pulse bg-amber-300/45 ring-2 ring-amber-200' : 'bg-amber-300/30 ring-1 ring-amber-200/70'
          }`}
          style={{
            width: size * 1.04,
            height: size * 0.42,
            boxShadow: selectable
              ? '0 0 14px 4px rgba(251,191,36,0.9)'
              : '0 0 10px 2px rgba(251,191,36,0.6)',
          }}
        />
      )}

      <svg
        viewBox="0 0 64 88"
        width={size}
        height={height}
        className={`relative z-10 overflow-visible ${finished ? 'opacity-90' : ''}`}
        style={{
          filter: selectable
            ? 'drop-shadow(0 0 5px rgba(251,191,36,0.9)) drop-shadow(0 6px 5px rgba(0,0,0,0.78))'
            : 'drop-shadow(0 5px 4px rgba(0,0,0,0.72))',
        }}
      >
        <defs>
          {/* Realistic enamel metallic body gradient (studio key light top-left) */}
          <linearGradient id={`enamel-${uid}`} x1="8%" y1="0%" x2="92%" y2="0%">
            <stop offset="0%" stopColor={deep} />
            <stop offset="22%" stopColor={mid} />
            <stop offset="38%" stopColor={hi} />
            <stop offset="56%" stopColor={mid} />
            <stop offset="84%" stopColor={low} />
            <stop offset="100%" stopColor={deep} />
          </linearGradient>

          {/* Top faceted cabochon dome */}
          <radialGradient id={`dome-${uid}`} cx="36%" cy="26%" r="72%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="20%" stopColor={hi} />
            <stop offset="55%" stopColor={mid} />
            <stop offset="86%" stopColor={low} />
            <stop offset="100%" stopColor={deep} />
          </radialGradient>

          {/* Turned antique brass metal gradient */}
          <linearGradient id={`gold-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4A2F07" />
            <stop offset="22%" stopColor="#D7A742" />
            <stop offset="44%" stopColor="#FFF2B8" />
            <stop offset="68%" stopColor="#C9922A" />
            <stop offset="100%" stopColor="#3B2304" />
          </linearGradient>

          {/* Crisp base disc top reflection */}
          <radialGradient id={`baseTop-${uid}`} cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor={hi} />
            <stop offset="50%" stopColor={mid} />
            <stop offset="100%" stopColor={deep} />
          </radialGradient>

          {/* Soft contact shadow on wood board */}
          <radialGradient id={`contact-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#000000" stopOpacity="0.72" />
            <stop offset="65%" stopColor="#000000" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Grounded contact shadow */}
        <ellipse cx="32" cy="81" rx="23.5" ry="6.2" fill={`url(#contact-${uid})`} />

        {/* Weighted brass bottom plinth */}
        <ellipse
          cx="32"
          cy="76.2"
          rx="21.5"
          ry="7.4"
          fill={`url(#gold-${uid})`}
          stroke="#261502"
          strokeWidth="1.2"
        />

        {/* Lower enamel skirt */}
        <path
          d="M 11.5 74.2 C 11.5 64.5 18.5 58 24.5 54 L 39.5 54 C 45.5 58 52.5 64.5 52.5 74.2 C 52.5 78.6 43.3 81.4 32 81.4 C 20.7 81.4 11.5 78.6 11.5 74.2 Z"
          fill={`url(#enamel-${uid})`}
          stroke={deep}
          strokeWidth="1.25"
        />

        {/* Fine beveled brass waist ring */}
        <ellipse
          cx="32"
          cy="54.2"
          rx="10.2"
          ry="3.1"
          fill={`url(#gold-${uid})`}
          stroke="#2B1803"
          strokeWidth="1"
        />

        {/* Sculpted slender hourglass column (classic Staunton / Club pin) */}
        <path
          d="M 22.8 53.5 C 25.4 43 26.8 34.5 27.3 26.5 L 36.7 26.5 C 37.2 34.5 38.6 43 41.2 53.5 C 36.5 56 27.5 56 22.8 53.5 Z"
          fill={`url(#enamel-${uid})`}
          stroke={deep}
          strokeWidth="1.15"
        />

        {/* Vertical specular sheen down column */}
        <path
          d="M 28.4 28 C 28 36 26.9 44.5 25.7 51.5"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.48"
          strokeWidth="2.1"
          strokeLinecap="round"
        />

        {/* Upper turned brass collar */}
        <ellipse
          cx="32"
          cy="26.5"
          rx="11.2"
          ry="3.6"
          fill={`url(#gold-${uid})`}
          stroke="#2B1803"
          strokeWidth="1.05"
        />

        {/* Classic compact jewel finial head (realistic proportions, NOT cartoonishly big) */}
        <circle
          cx="32"
          cy="15.8"
          r="9.8"
          fill={`url(#dome-${uid})`}
          stroke={deep}
          strokeWidth="1.25"
        />

        {/* Brass crown inlay dot on top */}
        <ellipse
          cx="32"
          cy="8.3"
          rx="3.2"
          ry="1.2"
          fill={`url(#gold-${uid})`}
          opacity="0.82"
        />

        {/* Crisp studio light reflection on dome */}
        <ellipse
          cx="28.1"
          cy="12.6"
          rx="3.4"
          ry="1.8"
          transform="rotate(-32 28.1 12.6)"
          fill="#FFFFFF"
          fillOpacity="0.78"
        />
        <circle cx="26.2" cy="16.2" r="1.05" fill="#FFFFFF" fillOpacity="0.52" />

        {/* Subtle front gloss crescent on skirt */}
        <path
          d="M 16.5 72.5 C 21.5 76.2 31.5 77.2 39 75.5"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.34"
          strokeWidth="1.8"
          strokeLinecap="round"
        />

        {/* Crisp rim highlight along base edge */}
        <ellipse
          cx="32"
          cy="74.2"
          rx="20.2"
          ry="5.8"
          fill="none"
          stroke={`url(#baseTop-${uid})`}
          strokeOpacity="0.25"
          strokeWidth="0.9"
        />
      </svg>
    </div>
  );
}
