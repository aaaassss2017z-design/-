import { LudoColor, LudoPlayer } from '../types';

export const LUDO_FINISH_STEP = 57;
export const LUDO_TURN_SECONDS = 20;
export const LUDO_DISCONNECT_GRACE_MS = 60_000;

export const LUDO_HOUSE_META: Record<
  LudoColor,
  {
    label: string;
    hex: string;
    dark: string;
    light: string;
    yardBg: string;
    startTrackIdx: number;
    quadrant: 'top-left' | 'top-right' | 'bottom-right' | 'bottom-left';
  }
> = {
  blue: {
    label: 'أزرق',
    hex: '#2563EB',
    dark: '#1D4ED8',
    light: '#BFDBFE',
    yardBg: '#1E40AF',
    startTrackIdx: 0,
    quadrant: 'top-left',
  },
  red: {
    label: 'أحمر',
    hex: '#DC2626',
    dark: '#991B1B',
    light: '#FECACA',
    yardBg: '#991B1B',
    startTrackIdx: 13,
    quadrant: 'top-right',
  },
  green: {
    label: 'أخضر',
    hex: '#16A34A',
    dark: '#166534',
    light: '#BBF7D0',
    yardBg: '#166534',
    startTrackIdx: 26,
    quadrant: 'bottom-right',
  },
  yellow: {
    label: 'أصفر',
    hex: '#D97706',
    dark: '#92400E',
    light: '#FEF08A',
    yardBg: '#B45309',
    startTrackIdx: 39,
    quadrant: 'bottom-left',
  },
};

export const LUDO_HOUSE_ORDER_FOR_COUNT: Record<number, LudoColor[]> = {
  2: ['blue', 'green'], // opposite diagonals for balanced 1v1!
  3: ['blue', 'red', 'green'],
  4: ['blue', 'red', 'green', 'yellow'],
};

/** Clockwise 52-square outer track on a 15x15 grid (row 0..14, col 0..14) */
export const LUDO_TRACK: Array<[number, number]> = [
  // Blue arm (indices 0..5)
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [5, 6],
  // Top arm going up col 6 -> top row -> down col 8 (indices 6..17)
  [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 7],
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // Right arm going right row 6 -> right col -> left row 8 (indices 18..30)
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // Bottom arm going down col 8 -> bottom row -> up col 6 (indices 31..43)
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // Left arm going left row 8 -> left col -> back to blue start (indices 44..51)
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
];

/** 5-square colored home columns leading into the center triangle */
export const LUDO_HOME_COLUMNS: Record<LudoColor, Array<[number, number]>> = {
  blue: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  red: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  green: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  yellow: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};

/** 4 base circle coordinates inside each house yard */
export const LUDO_YARD_SLOTS: Record<LudoColor, Array<[number, number]>> = {
  blue: [[1.6, 1.6], [1.6, 3.4], [3.4, 1.6], [3.4, 3.4]],
  red: [[1.6, 10.6], [1.6, 12.4], [3.4, 10.6], [3.4, 12.4]],
  green: [[10.6, 10.6], [10.6, 12.4], [12.4, 10.6], [12.4, 12.4]],
  yellow: [[10.6, 1.6], [10.6, 3.4], [12.4, 1.6], [12.4, 3.4]],
};

/** Center triangle resting slots for finished pieces (progress === 57) */
export const LUDO_CENTER_SLOTS: Record<LudoColor, [number, number]> = {
  blue: [7, 6.1],
  red: [6.1, 7],
  green: [7, 7.9],
  yellow: [7.9, 7],
};

/** Start squares (0, 13, 26, 39) AND Star squares (8, 21, 34, 47) are safe! */
export const LUDO_SAFE_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
export const LUDO_STAR_INDICES = new Set<number>([8, 21, 34, 47]);

export function ludoProgressToTrackIndex(house: LudoColor, progress: number): number | null {
  if (progress < 1 || progress > 51) return null;
  return (LUDO_HOUSE_META[house].startTrackIdx + progress - 1) % 52;
}

export function ludoPieceToGridCoords(
  house: LudoColor,
  pieceIndex: number,
  progress: number,
): [number, number] {
  if (progress <= 0) {
    return LUDO_YARD_SLOTS[house][pieceIndex % 4];
  }
  if (progress >= LUDO_FINISH_STEP) {
    return LUDO_CENTER_SLOTS[house];
  }
  if (progress >= 52) {
    const colIdx = Math.min(4, progress - 52);
    return LUDO_HOME_COLUMNS[house][colIdx];
  }
  const trackIdx = (LUDO_HOUSE_META[house].startTrackIdx + progress - 1) % 52;
  return LUDO_TRACK[trackIdx];
}

export function getMovableLudoPieces(player: LudoPlayer, roll: number): number[] {
  const movable: number[] = [];
  for (let i = 0; i < 4; i++) {
    const p = player.pieces[i];
    if (p === LUDO_FINISH_STEP) continue;
    if (p === 0) {
      if (roll === 6) movable.push(i);
    } else if (p + roll <= LUDO_FINISH_STEP) {
      movable.push(i);
    }
  }
  return movable;
}

/**
 * Smart Ludo AI heuristic:
 * 1) Win / enter center triangle (57)
 * 2) Capture an opponent piece
 * 3) Escape danger or land on a safe star/start square
 * 4) Enter protected home column (>= 52)
 * 5) Release a piece from home yard on a 6
 * 6) Advance furthest piece cleanly
 */
export function pickBestLudoAIMove(
  players: LudoPlayer[],
  currentIdx: number,
  roll: number,
): number {
  const me = players[currentIdx];
  const movable = getMovableLudoPieces(me, roll);
  if (movable.length <= 1) return movable[0] ?? -1;

  const opponents = players.filter((p, idx) => idx !== currentIdx && !p.left);

  const isUnderThreat = (trackIdx: number | null): boolean => {
    if (trackIdx === null || LUDO_SAFE_INDICES.has(trackIdx)) return false;
    for (const opp of opponents) {
      for (const op of opp.pieces) {
        const oppTrack = ludoProgressToTrackIndex(opp.house, op);
        if (oppTrack === null) continue;
        const dist = (trackIdx - oppTrack + 52) % 52;
        if (dist >= 1 && dist <= 6) return true;
      }
    }
    return false;
  };

  let bestPiece = movable[0];
  let bestScore = -Infinity;

  for (const idx of movable) {
    const curPos = me.pieces[idx];
    const targetPos = curPos === 0 ? 1 : curPos + roll;
    let score = 0;

    // Entering center home triangle
    if (targetPos === LUDO_FINISH_STEP) score += 1000;

    // Moving into home column (immune to capture!)
    if (curPos < 52 && targetPos >= 52) score += 260;

    const curTrack = ludoProgressToTrackIndex(me.house, curPos);
    const targetTrack = ludoProgressToTrackIndex(me.house, targetPos);

    // Capturing an opponent piece
    if (targetTrack !== null && !LUDO_SAFE_INDICES.has(targetTrack)) {
      const canCapture = opponents.some((opp) =>
        opp.pieces.some((op) => ludoProgressToTrackIndex(opp.house, op) === targetTrack),
      );
      if (canCapture) score += 750;
    }

    // Escaping immediate danger
    if (isUnderThreat(curTrack) && !isUnderThreat(targetTrack)) {
      score += 320;
    }

    // Avoid walking straight into danger
    if (isUnderThreat(targetTrack)) {
      score -= 180;
    }

    // Prefer landing on a safe star
    if (targetTrack !== null && LUDO_SAFE_INDICES.has(targetTrack)) {
      score += 140;
    }

    // Release from yard on 6 (keep pieces active!)
    if (curPos === 0 && roll === 6) {
      const activeCount = me.pieces.filter((p) => p > 0 && p < LUDO_FINISH_STEP).length;
      score += activeCount === 0 ? 450 : 210;
    }

    // Slight preference to advance furthest piece when scores tie
    score += targetPos * 1.5;

    if (score > bestScore) {
      bestScore = score;
      bestPiece = idx;
    }
  }

  return bestPiece;
}

export interface LudoMoveOutcome {
  fromProgress: number;
  toProgress: number;
  captured?: { uid: string; playerName: string; pieceIndex: number };
  reachedCenter: boolean;
  won: boolean;
  keepTurn: boolean;
  outcome: 'move' | 'enter' | 'capture' | 'home' | 'win';
  messageAr: string;
}

/**
 * Pure deterministic Ludo move evaluation shared between client (AI/Local) and server (Online).
 */
export function applyLudoPieceMove(
  players: LudoPlayer[],
  currentIdx: number,
  pieceIndex: number,
  roll: number,
): LudoMoveOutcome {
  const me = players[currentIdx];
  const fromProgress = me.pieces[pieceIndex];
  const toProgress = fromProgress === 0 ? 1 : fromProgress + roll;
  me.pieces[pieceIndex] = toProgress;

  // Check capture on outer track if NOT a safe square
  let captured: LudoMoveOutcome['captured'] = undefined;
  const targetTrack = ludoProgressToTrackIndex(me.house, toProgress);
  if (targetTrack !== null && !LUDO_SAFE_INDICES.has(targetTrack)) {
    for (let i = 0; i < players.length; i++) {
      if (i === currentIdx || players[i].left) continue;
      const opp = players[i];
      for (let pi = 0; pi < 4; pi++) {
        const oppTrack = ludoProgressToTrackIndex(opp.house, opp.pieces[pi]);
        if (oppTrack === targetTrack) {
          opp.pieces[pi] = 0;
          captured = { uid: opp.uid, playerName: opp.name, pieceIndex: pi };
          break;
        }
      }
      if (captured) break;
    }
  }

  const reachedCenter = toProgress === LUDO_FINISH_STEP;
  const won = me.pieces.every((p) => p === LUDO_FINISH_STEP);
  const keepTurn = !won && (roll === 6 || Boolean(captured) || reachedCenter);

  if (won) {
    return {
      fromProgress,
      toProgress,
      captured,
      reachedCenter,
      won: true,
      keepTurn: false,
      outcome: 'win',
      messageAr: `${me.name} دخّل الـ4 قطع وكسب اللعبة!`,
    };
  }
  if (reachedCenter) {
    return {
      fromProgress,
      toProgress,
      captured,
      reachedCenter: true,
      won: false,
      keepTurn: true,
      outcome: 'home',
      messageAr: `${me.name} وصّل قطعة للنص! ليه رمية كمان!`,
    };
  }
  if (captured) {
    return {
      fromProgress,
      toProgress,
      captured,
      reachedCenter: false,
      won: false,
      keepTurn: true,
      outcome: 'capture',
      messageAr: `${me.name} أكل قطعة ${captured.playerName} ورجّعها بيتها! ليه رمية كمان!`,
    };
  }
  if (fromProgress === 0) {
    return {
      fromProgress,
      toProgress,
      reachedCenter: false,
      won: false,
      keepTurn: true,
      outcome: 'enter',
      messageAr: `${me.name} طلّع قطعة جديدة! ليه رمية كمان علشان 6`,
    };
  }
  return {
    fromProgress,
    toProgress,
    reachedCenter: false,
    won: false,
    keepTurn: roll === 6,
    outcome: 'move',
    messageAr:
      roll === 6
        ? `${me.name} حرّك قطعته ورمى 6.. ليه رمية كمان!`
        : `${me.name} حرّك قطعته ${roll} خطوات`,
  };
}
