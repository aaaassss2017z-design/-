import React from 'react';
import {
  SNAKES_LADDERS,
  SNAKES_SLIDES,
  squareToGrid,
  squareToSvgCenter,
} from '../data/snakesConfig';
import { SnakesPlayer } from '../types';
import { BoardFigurine } from './BoardFigurine';

const SNAKE_PALETTES = [
  { body: '#8B5A2B', dark: '#3E2510', belly: '#C99B63', eye: '#FACC15' }, // Bronze viper
  { body: '#2F6F4E', dark: '#143324', belly: '#75B48D', eye: '#FDE047' }, // Forest emerald
  { body: '#9B4D2B', dark: '#4A2010', belly: '#D88D63', eye: '#FEF08A' }, // Copperhead
  { body: '#6D6532', dark: '#312E14', belly: '#B8AD6A', eye: '#FACC15' }, // Desert olive
];

function buildSnakePath(fromSq: number, toSq: number, seed: number): {
  d: string;
  headAngle: number;
  headX: number;
  headY: number;
  width: number;
} {
  const start = squareToSvgCenter(fromSq);
  const end = squareToSvgCenter(toSq);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const sign = seed % 2 === 0 ? 1 : -1;
  const amp = Math.min(95, Math.max(46, len * 0.16));

  const cp1x = start.x + dx * 0.25 + nx * amp * sign;
  const cp1y = start.y + dy * 0.25 + ny * amp * sign;
  const midx = start.x + dx * 0.5 - nx * (amp * 0.55) * sign;
  const midy = start.y + dy * 0.5 - ny * (amp * 0.55) * sign;
  const cp2x = start.x + dx * 0.78 + nx * (amp * 0.75) * sign;
  const cp2y = start.y + dy * 0.78 + ny * (amp * 0.75) * sign;

  // Tangent leaving head pointing outward/opposite body for natural head orientation
  const angleRad = Math.atan2(cp1y - start.y, cp1x - start.x);
  const headAngle = (angleRad * 180) / Math.PI + 180;

  return {
    d: `M ${start.x} ${start.y} Q ${cp1x} ${cp1y} ${midx} ${midy} T ${end.x} ${end.y}`,
    headAngle,
    headX: start.x,
    headY: start.y,
    width: Math.min(30, Math.max(22, len * 0.048)),
  };
}

function buildLadderGeometry(fromSq: number, toSq: number) {
  const a = squareToSvgCenter(fromSq);
  const b = squareToSvgCenter(toSq);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const halfW = 19;
  const nx = (-dy / len) * halfW;
  const ny = (dx / len) * halfW;

  const r1Start = { x: a.x + nx, y: a.y + ny };
  const r1End = { x: b.x + nx, y: b.y + ny };
  const r2Start = { x: a.x - nx, y: a.y - ny };
  const r2End = { x: b.x - nx, y: b.y - ny };

  const rungCount = Math.max(4, Math.floor(len / 52));
  const rungs: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  for (let i = 1; i <= rungCount; i++) {
    const t = i / (rungCount + 1);
    rungs.push({
      x1: r1Start.x + (r1End.x - r1Start.x) * t,
      y1: r1Start.y + (r1End.y - r1Start.y) * t,
      x2: r2Start.x + (r2End.x - r2Start.x) * t,
      y2: r2Start.y + (r2End.y - r2Start.y) * t,
    });
  }

  return { r1Start, r1End, r2Start, r2End, rungs };
}

export function Dice3D({
  value,
  rolling,
  size = 'md',
}: {
  value: number | null;
  rolling: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const face = value && value >= 1 && value <= 6 ? value : 6;
  const dim =
    size === 'sm' ? 'w-11 h-11 rounded-xl' : size === 'lg' ? 'w-20 h-20 rounded-2xl' : 'w-14 h-14 rounded-2xl';
  const pipSize = size === 'sm' ? 'w-2 h-2' : size === 'lg' ? 'w-3.5 h-3.5' : 'w-2.5 h-2.5';

  // Standard 3x3 grid pip positions (1..9)
  const pipMap: Record<number, number[]> = {
    1: [5],
    2: [1, 9],
    3: [1, 5, 9],
    4: [1, 3, 7, 9],
    5: [1, 3, 5, 7, 9],
    6: [1, 3, 4, 6, 7, 9],
  };
  const active = new Set(pipMap[face]);

  return (
    <div
      className={`${dim} relative shrink-0 select-none ${rolling ? 'dice-tumble' : ''}`}
      style={{
        perspective: '500px',
        background: 'linear-gradient(145deg, #fffdf8 0%, #efe4cc 55%, #cfc09f 100%)',
        boxShadow:
          '0 10px 22px -6px rgba(0,0,0,0.75), 3px 5px 0 #9f8c66, inset 0 2px 3px rgba(255,255,255,0.95), inset 0 -2px 4px rgba(120,96,58,0.45)',
        border: '1px solid rgba(255,250,235,0.9)',
      }}
      aria-label={`النرد: ${face}`}
    >
      <div className="w-full h-full grid grid-cols-3 grid-rows-3 place-items-center p-2">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((slot) => (
          <span
            key={slot}
            className={`${pipSize} rounded-full transition-opacity ${
              active.has(slot) ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              background:
                face === 6 || face === 1
                  ? 'radial-gradient(circle at 35% 35%, #43220c 0%, #1c0f06 100%)'
                  : 'radial-gradient(circle at 35% 35%, #3a2b1c 0%, #140f0a 100%)',
              boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.85), 0 0.5px 0 rgba(255,255,255,0.5)',
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function SnakesBoard({
  players,
  displayedPositions,
  hoppingUid,
  hopTick = 0,
  glidingUid,
  activeTurnUid,
}: {
  players: SnakesPlayer[];
  displayedPositions: Record<string, number>;
  hoppingUid?: string | null;
  hopTick?: number;
  glidingUid?: string | null;
  activeTurnUid?: string | null;
}) {
  // Build 100 cells visually row 0 (top 100..91) -> row 9 (bottom 1..10)
  const cells = React.useMemo(() => {
    const grid: Array<{ sq: number; row: number; col: number; isDark: boolean }> = [];
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const rowFromBottom = 9 - r;
        const offset = rowFromBottom % 2 === 0 ? c : 9 - c;
        const sq = rowFromBottom * 10 + offset + 1;
        const isDark = (r + c) % 2 === 1;
        grid.push({ sq, row: r, col: c, isDark });
      }
    }
    return grid;
  }, []);

  // Group players by current displayed square (for clean offset when multiple pawns share a cell)
  const playersBySquare = React.useMemo(() => {
    const map = new Map<number, SnakesPlayer[]>();
    players
      .filter((p) => !p.left)
      .forEach((p) => {
        const pos = displayedPositions[p.uid] ?? p.position;
        if (pos >= 1 && pos <= 100) {
          const list = map.get(pos) || [];
          list.push(p);
          map.set(pos, list);
        }
      });
    return map;
  }, [players, displayedPositions]);

  const ladderEntries = React.useMemo(() => Object.entries(SNAKES_LADDERS), []);
  const snakeEntries = React.useMemo(() => Object.entries(SNAKES_SLIDES), []);

  return (
    <div className="snakes-board-frame rounded-[20px] p-[7px] w-full aspect-square select-none">
      <div className="snakes-board-wood-inner rounded-[14px] p-[4px] w-full h-full relative">
        <div
          className="relative w-full h-full grid grid-cols-10 grid-rows-10 rounded-[10px] overflow-hidden"
          dir="ltr"
        >
          {/* 100 Textured Realistic Squares */}
          {cells.map((cell) => {
            const isFinish = cell.sq === 100;
            const isStart = cell.sq === 1;
            return (
              <div
                key={cell.sq}
                className="relative border-[0.5px] border-black/30 flex items-start justify-start p-[2px]"
                style={{
                  background: isFinish
                    ? 'linear-gradient(135deg, #F5D27D 0%, #B88028 100%)'
                    : cell.isDark
                      ? 'linear-gradient(145deg, #1E4235 0%, #132C23 100%)'
                      : 'linear-gradient(145deg, #E2CEAA 0%, #C6AD82 100%)',
                }}
              >
                <span
                  className={`text-[8px] sm:text-[9.5px] font-black leading-none tabular-nums ${
                    isFinish
                      ? 'text-[#1c1004]'
                      : cell.isDark
                        ? 'text-[#EAD6AE]/90'
                        : 'text-[#243B32]/90'
                  }`}
                >
                  {cell.sq}
                </span>
                {isStart && (
                  <span className="absolute bottom-[1px] right-[2px] text-[6px] font-black text-emerald-900/75">
                    ▶
                  </span>
                )}
                {isFinish && (
                  <span className="absolute inset-0 flex items-center justify-center text-[13px] opacity-85 pointer-events-none">
                    👑
                  </span>
                )}
              </div>
            );
          })}

          {/* SVG Overlay: Realistic Wooden Ladders & Scaled Snakes */}
          <svg
            viewBox="0 0 1000 1000"
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="woodRail" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#5C3618" />
                <stop offset="35%" stopColor="#C48747" />
                <stop offset="65%" stopColor="#E0A965" />
                <stop offset="100%" stopColor="#4A2910" />
              </linearGradient>

              {SNAKE_PALETTES.map((pal, i) => (
                <pattern
                  key={i}
                  id={`snakeScale-${i}`}
                  width="18"
                  height="18"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <rect width="18" height="18" fill={pal.body} />
                  <rect
                    x="2"
                    y="2"
                    width="14"
                    height="14"
                    rx="2"
                    fill="none"
                    stroke={pal.dark}
                    strokeWidth="2.4"
                    opacity="0.72"
                  />
                  <circle cx="9" cy="9" r="3" fill={pal.belly} opacity="0.58" />
                </pattern>
              ))}

              <filter id="objShadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="4" dy="7" stdDeviation="5" floodColor="#000000" floodOpacity="0.62" />
              </filter>
            </defs>

            {/* Wooden Ladders */}
            {ladderEntries.map(([fromStr, toStr]) => {
              const fromSq = Number(fromStr);
              const toSq = Number(toStr);
              const g = buildLadderGeometry(fromSq, toSq);
              return (
                <g key={`lad-${fromSq}`} filter="url(#objShadow)">
                  {g.rungs.map((r, idx) => (
                    <g key={idx}>
                      <line
                        x1={r.x1}
                        y1={r.y1}
                        x2={r.x2}
                        y2={r.y2}
                        stroke="#4E2D13"
                        strokeWidth="12"
                        strokeLinecap="round"
                      />
                      <line
                        x1={r.x1}
                        y1={r.y1}
                        x2={r.x2}
                        y2={r.y2}
                        stroke="#D49A57"
                        strokeWidth="6.5"
                        strokeLinecap="round"
                      />
                    </g>
                  ))}
                  <line
                    x1={g.r1Start.x}
                    y1={g.r1Start.y}
                    x2={g.r1End.x}
                    y2={g.r1End.y}
                    stroke="#3C210C"
                    strokeWidth="15"
                    strokeLinecap="round"
                  />
                  <line
                    x1={g.r1Start.x}
                    y1={g.r1Start.y}
                    x2={g.r1End.x}
                    y2={g.r1End.y}
                    stroke="#D69A52"
                    strokeWidth="8.5"
                    strokeLinecap="round"
                  />
                  <line
                    x1={g.r2Start.x}
                    y1={g.r2Start.y}
                    x2={g.r2End.x}
                    y2={g.r2End.y}
                    stroke="#3C210C"
                    strokeWidth="15"
                    strokeLinecap="round"
                  />
                  <line
                    x1={g.r2Start.x}
                    y1={g.r2Start.y}
                    x2={g.r2End.x}
                    y2={g.r2End.y}
                    stroke="#D69A52"
                    strokeWidth="8.5"
                    strokeLinecap="round"
                  />
                  {g.rungs.map((r, idx) => (
                    <g key={`b-${idx}`}>
                      <circle cx={r.x1} cy={r.y1} r="2.2" fill="#FDE68A" opacity="0.85" />
                      <circle cx={r.x2} cy={r.y2} r="2.2" fill="#FDE68A" opacity="0.85" />
                    </g>
                  ))}
                </g>
              );
            })}

            {/* Realistic Scaled Snakes */}
            {snakeEntries.map(([headStr, tailStr], idx) => {
              const headSq = Number(headStr);
              const tailSq = Number(tailStr);
              const palIdx = idx % SNAKE_PALETTES.length;
              const pal = SNAKE_PALETTES[palIdx];
              const s = buildSnakePath(headSq, tailSq, idx);
              return (
                <g key={`snk-${headSq}`} filter="url(#objShadow)">
                  <path
                    d={s.d}
                    fill="none"
                    stroke={pal.dark}
                    strokeWidth={s.width + 6}
                    strokeLinecap="round"
                  />
                  <path
                    d={s.d}
                    fill="none"
                    stroke={`url(#snakeScale-${palIdx})`}
                    strokeWidth={s.width}
                    strokeLinecap="round"
                  />
                  <path
                    d={s.d}
                    fill="none"
                    stroke={pal.belly}
                    strokeWidth={s.width * 0.24}
                    strokeLinecap="round"
                    opacity="0.48"
                  />
                  <g transform={`translate(${s.headX}, ${s.headY}) rotate(${s.headAngle})`}>
                    <path
                      d="M 20 0 L 34 0 M 34 0 L 41 -5 M 34 0 L 41 5"
                      fill="none"
                      stroke="#DC2626"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                    <path
                      d="M -16 -13 C -2 -20 18 -14 24 0 C 18 14 -2 20 -16 13 C -22 7 -22 -7 -16 -13 Z"
                      fill={pal.body}
                      stroke={pal.dark}
                      strokeWidth="3.2"
                    />
                    <ellipse cx="0" cy="0" rx="10" ry="6" fill={pal.dark} opacity="0.4" />
                    <circle cx="9" cy="-8" r="4.3" fill={pal.eye} stroke={pal.dark} strokeWidth="1.2" />
                    <ellipse cx="10" cy="-8" rx="1.4" ry="3.1" fill="#09090B" />
                    <circle cx="9" cy="8" r="4.3" fill={pal.eye} stroke={pal.dark} strokeWidth="1.2" />
                    <ellipse cx="10" cy="8" rx="1.4" ry="3.1" fill="#09090B" />
                    <circle cx="19" cy="-3.2" r="1.3" fill={pal.dark} />
                    <circle cx="19" cy="3.2" r="1.3" fill={pal.dark} />
                  </g>
                </g>
              );
            })}
          </svg>

          {/* Luxury Weighted Board Tokens Layer (smooth calm movement + ladder/snake glide) */}
          <div className="absolute inset-0 pointer-events-none z-20">
            {Array.from(playersBySquare.entries()).map(([sq, list]) => {
              const { row, col } = squareToGrid(sq);
              return list.map((p, idx) => {
                const offsets =
                  list.length === 1
                    ? [[0, 0]]
                    : list.length === 2
                      ? [
                          [-11, 0],
                          [11, 0],
                        ]
                      : list.length === 3
                        ? [
                            [-11, -7],
                            [11, -7],
                            [0, 9],
                          ]
                        : [
                            [-10, -8],
                            [10, -8],
                            [-10, 9],
                            [10, 9],
                          ];
                const [ox, oy] = offsets[idx % offsets.length];
                const isTurn = activeTurnUid === p.uid;
                const isHopping = hoppingUid === p.uid;
                const isGliding = glidingUid === p.uid;
                const moveMs = isGliding ? 960 : 410;
                const easing = isGliding
                  ? 'cubic-bezier(0.22, 1, 0.36, 1)'
                  : 'cubic-bezier(0.32, 0.72, 0.25, 1)';

                return (
                  <div
                    key={p.uid}
                    style={{
                      position: 'absolute',
                      left: `${(col + 0.5) * 10}%`,
                      top: `${(row + 0.5) * 10}%`,
                      zIndex: isHopping || isGliding ? 30 : isTurn ? 22 : 20,
                      transform: `translate(calc(-50% + ${ox}px), calc(-74% + ${oy}px))`,
                      transition: `left ${moveMs}ms ${easing}, top ${moveMs}ms ${easing}`,
                    }}
                  >
                    <div
                      key={isHopping ? `hop-${hopTick}` : isGliding ? `glide-${hopTick}` : 'idle'}
                      className={isGliding ? 'pawn-glide' : isHopping ? 'pawn-hop' : ''}
                    >
                      <BoardFigurine
                        color={p.color}
                        size={list.length > 1 ? 21 : 26}
                        activeTurn={isTurn}
                      />
                    </div>
                  </div>
                );
              });
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
