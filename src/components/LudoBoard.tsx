import React from 'react';
import { Star } from 'lucide-react';
import { LudoColor, LudoPlayer } from '../types';
import {
  LUDO_FINISH_STEP,
  LUDO_HOME_COLUMNS,
  LUDO_HOUSE_META,
  ludoPieceToGridCoords,
  LUDO_STAR_INDICES,
  LUDO_TRACK,
  LUDO_YARD_SLOTS,
} from '../data/ludoConfig';
import { BoardFigurine } from './BoardFigurine';
import { getInitial } from '../utils/feedback';

export function LudoBoard({
  players,
  activeTurnUid,
  movablePieceIndices,
  canSelectPieces,
  onSelectPiece,
}: {
  players: LudoPlayer[];
  activeTurnUid?: string | null;
  movablePieceIndices: number[];
  canSelectPieces: boolean;
  onSelectPiece: (pieceIndex: number) => void;
}) {
  // Build lookup of special track cells
  const cellMeta = React.useMemo(() => {
    const startMap = new Map<string, LudoColor>();
    const starSet = new Set<string>();
    const homeColMap = new Map<string, LudoColor>();

    (['blue', 'red', 'green', 'yellow'] as LudoColor[]).forEach((house) => {
      const startIdx = LUDO_HOUSE_META[house].startTrackIdx;
      const [sr, sc] = LUDO_TRACK[startIdx];
      startMap.set(`${sr},${sc}`, house);
      LUDO_HOME_COLUMNS[house].forEach(([hr, hc]) => {
        homeColMap.set(`${hr},${hc}`, house);
      });
    });

    LUDO_STAR_INDICES.forEach((idx) => {
      const [r, c] = LUDO_TRACK[idx];
      starSet.add(`${r},${c}`);
    });

    return { startMap, starSet, homeColMap };
  }, []);

  // Flatten all active pieces and group by exact cell position for crisp stacking offsets
  const renderedPieces = React.useMemo(() => {
    const all: Array<{
      key: string;
      player: LudoPlayer;
      pieceIndex: number;
      progress: number;
      row: number;
      col: number;
      selectable: boolean;
      finished: boolean;
    }> = [];

    players
      .filter((p) => !p.left)
      .forEach((p) => {
        for (let i = 0; i < 4; i++) {
          const prog = p.pieces[i];
          const [row, col] = ludoPieceToGridCoords(p.house, i, prog);
          const selectable =
            canSelectPieces &&
            p.uid === activeTurnUid &&
            movablePieceIndices.includes(i);
          all.push({
            key: `${p.uid}-${i}`,
            player: p,
            pieceIndex: i,
            progress: prog,
            row,
            col,
            selectable,
            finished: prog >= LUDO_FINISH_STEP,
          });
        }
      });

    // Group by rounded cell coordinates so multiple figurines on one square fan neatly
    const groups = new Map<string, typeof all>();
    all.forEach((item) => {
      const gk = `${item.row.toFixed(1)},${item.col.toFixed(1)}`;
      const list = groups.get(gk) || [];
      list.push(item);
      groups.set(gk, list);
    });

    const positioned: Array<(typeof all)[number] & { ox: number; oy: number; stackCount: number }> = [];
    groups.forEach((group) => {
      const n = group.length;
      const offsets =
        n === 1
          ? [[0, 0]]
          : n === 2
            ? [[-6, 0], [6, 0]]
            : n === 3
              ? [[-6, -4], [6, -4], [0, 5]]
              : [[-6, -5], [6, -5], [-6, 5], [6, 5]];
      group.forEach((item, idx) => {
        const [ox, oy] = offsets[idx % offsets.length];
        positioned.push({ ...item, ox, oy, stackCount: n });
      });
    });

    // Sort selectable pieces last so they always render cleanly on top and catch taps
    positioned.sort((a, b) => Number(a.selectable) - Number(b.selectable));
    return positioned;
  }, [players, activeTurnUid, movablePieceIndices, canSelectPieces]);

  const cells = React.useMemo(() => {
    const out: Array<{ r: number; c: number }> = [];
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        out.push({ r, c });
      }
    }
    return out;
  }, []);

  const isInYardOrCenter = (r: number, c: number) => {
    if (r <= 5 && c <= 5) return true; // Blue yard
    if (r <= 5 && c >= 9) return true; // Red yard
    if (r >= 9 && c >= 9) return true; // Green yard
    if (r >= 9 && c <= 5) return true; // Yellow yard
    if (r >= 6 && r <= 8 && c >= 6 && c <= 8) return true; // Center home
    return false;
  };

  return (
    <div className="snakes-board-frame rounded-[20px] p-[7px] w-full aspect-square select-none">
      <div className="snakes-board-wood-inner rounded-[14px] p-[4px] w-full h-full relative">
        <div
          className="relative w-full h-full rounded-[10px] overflow-hidden bg-[#efe1c6]"
          dir="ltr"
        >
          {/* 15x15 Grid Track Cells */}
          <div className="grid grid-cols-15 grid-rows-15 w-full h-full" style={{ gridTemplateColumns: 'repeat(15, 1fr)', gridTemplateRows: 'repeat(15, 1fr)' }}>
            {cells.map(({ r, c }) => {
              if (isInYardOrCenter(r, c)) {
                return <div key={`${r}-${c}`} className="w-full h-full" />;
              }
              const key = `${r},${c}`;
              const startHouse = cellMeta.startMap.get(key);
              const homeHouse = cellMeta.homeColMap.get(key);
              const isStar = cellMeta.starSet.has(key);

              let bg = (r + c) % 2 === 0 ? '#f3e7cf' : '#e6d3b1';
              if (startHouse) bg = LUDO_HOUSE_META[startHouse].hex;
              else if (homeHouse) bg = LUDO_HOUSE_META[homeHouse].hex;

              return (
                <div
                  key={`${r}-${c}`}
                  className="relative flex items-center justify-center border-[0.5px] border-[#6b4f2d]/40"
                  style={{ backgroundColor: bg }}
                >
                  {isStar && (
                    <Star
                      className="w-[70%] h-[70%] fill-[#b8860b] stroke-[#5c3d08] drop-shadow-sm"
                      strokeWidth={1.6}
                    />
                  )}
                  {startHouse && (
                    <span className="w-2 h-2 rounded-full bg-white/75 shadow-inner" />
                  )}
                </div>
              );
            })}
          </div>

          {/* 4 Luxury Wooden Houses (exact quadrant match to attached screenshot) */}
          {(
            [
              { house: 'blue' as LudoColor, top: 0, left: 0 },
              { house: 'red' as LudoColor, top: 0, left: 60 },
              { house: 'yellow' as LudoColor, top: 60, left: 0 },
              { house: 'green' as LudoColor, top: 60, left: 60 },
            ] as const
          ).map(({ house, top, left }) => {
            const meta = LUDO_HOUSE_META[house];
            const yardPlayer = players.find((p) => p.house === house && !p.left);
            const isActiveHouse = yardPlayer && yardPlayer.uid === activeTurnUid;
            return (
              <div
                key={house}
                className={`absolute p-[3.2%] transition-shadow ${
                  isActiveHouse ? 'ring-2 ring-inset ring-amber-300' : ''
                }`}
                style={{
                  top: `${top}%`,
                  left: `${left}%`,
                  width: '40%',
                  height: '40%',
                  background: `linear-gradient(145deg, ${meta.hex} 0%, ${meta.dark} 100%)`,
                  boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.35)',
                }}
              >
                <div
                  className="w-full h-full rounded-[14px] relative border-2 border-amber-200/45 shadow-inner"
                  style={{
                    background: 'linear-gradient(145deg, #f7ecd6 0%, #e5d2ad 100%)',
                  }}
                >
                  {/* 4 Recessed Circular Base Slots */}
                  {LUDO_YARD_SLOTS[house].map(([sr, sc], idx) => {
                    const relTop = ((sr - (house === 'yellow' || house === 'green' ? 9 : 0)) / 6) * 100;
                    const relLeft = ((sc - (house === 'red' || house === 'green' ? 9 : 0)) / 6) * 100;
                    return (
                      <span
                        key={idx}
                        className="absolute w-[24%] h-[24%] rounded-full border-2 shadow-inner"
                        style={{
                          top: `${relTop}%`,
                          left: `${relLeft}%`,
                          transform: 'translate(-20%, -20%)',
                          backgroundColor: meta.light,
                          borderColor: meta.hex,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Center 4-Triangle Royal Home Finish */}
          <div
            className="absolute border-2 border-amber-300/65 shadow-inner overflow-hidden"
            style={{ top: '40%', left: '40%', width: '20%', height: '20%' }}
          >
            <svg viewBox="0 0 100 100" className="w-full h-full block">
              <polygon points="0,0 100,0 50,50" fill={LUDO_HOUSE_META.red.hex} stroke="#fff" strokeOpacity="0.45" strokeWidth="1.5" />
              <polygon points="100,0 100,100 50,50" fill={LUDO_HOUSE_META.green.hex} stroke="#fff" strokeOpacity="0.45" strokeWidth="1.5" />
              <polygon points="100,100 0,100 50,50" fill={LUDO_HOUSE_META.yellow.hex} stroke="#fff" strokeOpacity="0.45" strokeWidth="1.5" />
              <polygon points="0,100 0,0 50,50" fill={LUDO_HOUSE_META.blue.hex} stroke="#fff" strokeOpacity="0.45" strokeWidth="1.5" />
              <circle cx="50" cy="50" r="10" fill="#fde68a" stroke="#78350f" strokeWidth="2" />
            </svg>
          </div>

          {/* 3D Sculpted Realistic Figurine Pieces */}
          <div className="absolute inset-0 z-20 pointer-events-none">
            {renderedPieces.map((item) => {
              const cellSize = 100 / 15;
              const leftPct = (item.col + 0.5) * cellSize;
              const topPct = (item.row + 0.5) * cellSize;
              const isYardPiece = item.progress <= 0;

              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={!item.selectable}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (item.selectable) onSelectPiece(item.pieceIndex);
                  }}
                  aria-label={`قطعة ${item.player.name} رقم ${item.pieceIndex + 1}`}
                  style={{
                    position: 'absolute',
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    transform: `translate(calc(-50% + ${item.ox}px), calc(${isYardPiece ? '-60%' : '-72%'} + ${item.oy}px))`,
                    transition:
                      'left 260ms cubic-bezier(0.22,1,0.36,1), top 260ms cubic-bezier(0.22,1,0.36,1)',
                    zIndex: item.selectable ? 50 : Math.round(item.row) + 10,
                    pointerEvents: item.selectable ? 'auto' : 'none',
                  }}
                  className={`flex items-center justify-center p-1 -m-1 ${
                    item.selectable ? 'scale-115 active:scale-95' : ''
                  }`}
                >
                  <BoardFigurine
                    color={item.player.color}
                    size={item.finished ? 15 : item.stackCount > 1 ? 18 : 22}
                    activeTurn={item.player.uid === activeTurnUid && !item.finished}
                    selectable={item.selectable}
                    finished={item.finished}
                    label={item.finished ? undefined : getInitial(item.player.name)}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
