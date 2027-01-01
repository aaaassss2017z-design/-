// Shared Snakes & Ladders board geometry & rules (used identically by client and server.ts)

export const BOARD_SIZE = 100;
export const SNAKES_TURN_SECONDS = 20;
export const SNAKES_DISCONNECT_GRACE_MS = 60_000;

export const SNAKES_PLAYER_COLORS = [
  '#E53E3E', // أحمر
  '#2563EB', // أزرق
  '#22C55E', // أخضر
  '#F59E0B', // ذهبي
];

export const SNAKES_LADDERS: Record<number, number> = {
  4: 14,
  9: 31,
  20: 38,
  28: 84,
  40: 59,
  51: 67,
  63: 81,
  71: 91,
};

export const SNAKES_SLIDES: Record<number, number> = {
  17: 7,
  54: 34,
  62: 19,
  64: 60,
  87: 24,
  93: 73,
  95: 75,
  98: 78,
};

/**
 * Converts square number (1..100) to visual grid coordinates (row 0 = top, col 0 = left).
 * Bottom row (row 9): 1..10 left-to-right.
 * Next row up (row 8): 20..11 left-to-right (boustrophedon zig-zag).
 * Top row (row 0): 100..91 left-to-right.
 */
export function squareToGrid(sq: number): { row: number; col: number } {
  const clamped = Math.max(1, Math.min(100, sq));
  const zeroIdx = clamped - 1;
  const rowFromBottom = Math.floor(zeroIdx / 10); // 0 bottom .. 9 top
  const offset = zeroIdx % 10;
  const col = rowFromBottom % 2 === 0 ? offset : 9 - offset;
  const row = 9 - rowFromBottom;
  return { row, col };
}

/**
 * Returns center coordinates in SVG viewBox 0..1000 x 0..1000 space.
 */
export function squareToSvgCenter(sq: number): { x: number; y: number } {
  const { row, col } = squareToGrid(sq);
  return {
    x: col * 100 + 50,
    y: row * 100 + 50,
  };
}

export interface MoveEvaluation {
  from: number;
  path: number[];
  finalPos: number;
  outcome: 'normal' | 'ladder' | 'snake' | 'overshoot' | 'triple_six' | 'win' | 'bonus_six';
  jumpFrom?: number;
  jumpTo?: number;
  nextConsecutiveSixes: number;
  keepTurn: boolean;
  messageAr: string;
}

/**
 * Pure deterministic rule evaluation shared between client (AI/Local) and server (Online).
 */
export function applySnakesMove(
  playerName: string,
  pos: number,
  consecutiveSixes: number,
  roll: number,
): MoveEvaluation {
  // Rule: Three consecutive 6s -> turn forfeited!
  if (roll === 6 && consecutiveSixes >= 2) {
    return {
      from: pos,
      path: [],
      finalPos: pos,
      outcome: 'triple_six',
      nextConsecutiveSixes: 0,
      keepTurn: false,
      messageAr: `${playerName} رمى 6 تلات مرات ورا بعض.. دوره راح!`,
    };
  }

  const nextSixStreak = roll === 6 ? consecutiveSixes + 1 : 0;

  // Rule: Exact roll required to reach 100
  if (pos + roll > BOARD_SIZE) {
    return {
      from: pos,
      path: [],
      finalPos: pos,
      outcome: 'overshoot',
      nextConsecutiveSixes: 0,
      keepTurn: false,
      messageAr: `${playerName} محتاج رقم مظبوط يوصل لـ100 — يفضل مكانه (${pos})`,
    };
  }

  const path: number[] = [];
  for (let s = pos + 1; s <= pos + roll; s++) {
    path.push(s);
  }
  const landed = pos + roll;

  // Check exact win
  if (landed === BOARD_SIZE) {
    return {
      from: pos,
      path,
      finalPos: BOARD_SIZE,
      outcome: 'win',
      nextConsecutiveSixes: 0,
      keepTurn: false,
      messageAr: `${playerName} وصل للمربع 100 وكسب اللعبة!`,
    };
  }

  // Check ladder bottom
  const ladderTop = SNAKES_LADDERS[landed];
  if (ladderTop) {
    return {
      from: pos,
      path,
      finalPos: ladderTop,
      outcome: 'ladder',
      jumpFrom: landed,
      jumpTo: ladderTop,
      nextConsecutiveSixes: nextSixStreak,
      keepTurn: roll === 6,
      messageAr:
        roll === 6
          ? `${playerName} طلع السلم لـ ${ladderTop} ورمى 6.. ليك رمية كمان!`
          : `${playerName} طلع السلم من ${landed} إلى ${ladderTop}!`,
    };
  }

  // Check snake head
  const snakeTail = SNAKES_SLIDES[landed];
  if (snakeTail) {
    return {
      from: pos,
      path,
      finalPos: snakeTail,
      outcome: 'snake',
      jumpFrom: landed,
      jumpTo: snakeTail,
      nextConsecutiveSixes: nextSixStreak,
      keepTurn: roll === 6,
      messageAr:
        roll === 6
          ? `أوبا! التعبان نزّل ${playerName} لـ ${snakeTail}.. بس معاك رمية كمان علشان 6`
          : `أوبا! التعبان نزّل ${playerName} من ${landed} إلى ${snakeTail}!`,
    };
  }

  // Bonus 6
  if (roll === 6) {
    return {
      from: pos,
      path,
      finalPos: landed,
      outcome: 'bonus_six',
      nextConsecutiveSixes: nextSixStreak,
      keepTurn: true,
      messageAr: `رميت 6.. ليك رمية كمان يا ${playerName}!`,
    };
  }

  return {
    from: pos,
    path,
    finalPos: landed,
    outcome: 'normal',
    nextConsecutiveSixes: 0,
    keepTurn: false,
    messageAr: `${playerName} اتحرك للمربع ${landed}`,
  };
}
