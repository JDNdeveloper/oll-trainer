// Move notation: parsing user-entered algs, inverting them, and formatting them back to text.

// Faces and slices that turn part of the cube, plus whole-cube rotations.
export type MoveBase =
  | 'U' | 'D' | 'L' | 'R' | 'F' | 'B'
  | 'u' | 'd' | 'l' | 'r' | 'f' | 'b'
  | 'M' | 'E' | 'S'
  | 'x' | 'y' | 'z';

export interface Move {
  base: MoveBase;
  // Quarter turns clockwise: 1, 2 or 3 (3 is a prime move).
  amount: 1 | 2 | 3;
}

export interface ParseResult {
  moves: Move[];
  // Present when the text has characters that are not moves.
  error?: string;
}

const ROTATIONS = new Set(['x', 'y', 'z']);
const SLICES = new Set(['M', 'E', 'S']);

// Normalizes the many spellings people use for one move before tokenizing.
function normalizeText(text: string): string {
  return (
    text
      // Curly quotes, backticks and primes all mean a prime move.
      .replace(/[’‘′`´]/g, "'")
      // Brackets and commas only group moves for memorization.
      .replace(/[()[\]{},.]/g, ' ')
  );
}

// Parses an alg generously: any spacing, brackets, "Rw" or "r" for wide moves,
// "R2'" or "R'2", and a capital I in place of a lowercase L (as the video renders it).
export function parseAlg(text: string): ParseResult {
  const source = normalizeText(text);
  const moves: Move[] = [];
  const tokenPattern = /\s*([UDLRFBudlrfbMESmesxyzXYZI])(w?)(\d*)('?)(\d*)/y;
  let position = 0;
  while (position < source.length) {
    if (/^\s*$/.test(source.slice(position))) {
      break;
    }
    tokenPattern.lastIndex = position;
    const match = tokenPattern.exec(source);
    if (!match) {
      const rest = source.slice(position).trim();
      return { moves, error: `Unrecognized text: "${rest.slice(0, 12)}"` };
    }
    position = tokenPattern.lastIndex;
    const [, letter, wide, countBefore, prime, countAfter] = match;
    let base = letter;
    if (base === 'I') {
      base = 'l';
    }
    if (/[XYZ]/.test(base)) {
      base = base.toLowerCase();
    }
    if (/[mes]/.test(base)) {
      base = base.toUpperCase();
    }
    if (wide) {
      if (ROTATIONS.has(base) || SLICES.has(base)) {
        return { moves, error: `"${letter}w" is not a move` };
      }
      base = base.toLowerCase();
    }
    const countText = countBefore || countAfter;
    const count = countText ? parseInt(countText, 10) : 1;
    let amount = ((count % 4) + 4) % 4;
    if (prime) {
      amount = (4 - amount) % 4;
    }
    if (amount === 0) {
      continue;
    }
    moves.push({ base: base as MoveBase, amount: amount as 1 | 2 | 3 });
  }
  return { moves };
}

export function invertMoves(moves: Move[]): Move[] {
  return moves
    .slice()
    .reverse()
    .map((move) => ({ base: move.base, amount: (4 - move.amount) as 1 | 2 | 3 }));
}

// Combines adjacent turns of the same layer, so "U U" becomes "U2" and "R R'" disappears.
export function simplifyMoves(moves: Move[]): Move[] {
  const result: Move[] = [];
  for (const move of moves) {
    const last = result[result.length - 1];
    if (last && last.base === move.base) {
      const amount = (last.amount + move.amount) % 4;
      result.pop();
      if (amount !== 0) {
        result.push({ base: move.base, amount: amount as 1 | 2 | 3 });
      }
    } else {
      result.push({ ...move });
    }
  }
  return result;
}

type FaceBase = 'U' | 'D' | 'L' | 'R' | 'F' | 'B';
const FACE_BASES = new Set<MoveBase>(['U', 'D', 'L', 'R', 'F', 'B']);

// Each wide or slice move as a face turn plus a rotation that does the same thing. For example "r"
// turns the R and M layers, which is the same as turning L and then rotating the whole cube with x.
const AS_FACE_TURNS: Partial<Record<MoveBase, Move[]>> = {
  r: [{ base: 'L', amount: 1 }, { base: 'x', amount: 1 }],
  l: [{ base: 'R', amount: 1 }, { base: 'x', amount: 3 }],
  u: [{ base: 'D', amount: 1 }, { base: 'y', amount: 1 }],
  d: [{ base: 'U', amount: 1 }, { base: 'y', amount: 3 }],
  f: [{ base: 'B', amount: 1 }, { base: 'z', amount: 1 }],
  b: [{ base: 'F', amount: 1 }, { base: 'z', amount: 3 }],
  M: [{ base: 'R', amount: 1 }, { base: 'L', amount: 3 }, { base: 'x', amount: 3 }],
  E: [{ base: 'U', amount: 1 }, { base: 'D', amount: 3 }, { base: 'y', amount: 3 }],
  S: [{ base: 'F', amount: 3 }, { base: 'B', amount: 1 }, { base: 'z', amount: 1 }],
};

// Where each face's layer goes after one clockwise quarter rotation: after x, the layer that was
// at F is at U, so a later "U" turns the layer that sits at F when the cube is never rotated.
const AFTER_ROTATION: Record<'x' | 'y' | 'z', Partial<Record<FaceBase, FaceBase>>> = {
  x: { U: 'F', F: 'D', D: 'B', B: 'U' },
  y: { F: 'R', R: 'B', B: 'L', L: 'F' },
  z: { U: 'L', L: 'D', D: 'R', R: 'U' },
};

// Rewrites moves using only U, D, L, R, F and B turns with the cube held still, like a scramble.
// The result leaves the cube in the same state up to a rotation of the whole cube, and the
// centers never move, so the top center stays on top.
export function toFaceTurns(moves: Move[]): Move[] {
  // Maps a face name in the rotated cube's frame to the face it is when the cube is held still.
  let frame: Record<FaceBase, FaceBase> = { U: 'U', D: 'D', L: 'L', R: 'R', F: 'F', B: 'B' };
  const result: Move[] = [];
  const quarterTurns = moves.flatMap((move) => Array.from({ length: move.amount }, () => move.base));
  for (const base of quarterTurns.flatMap((base) => {
    const parts = AS_FACE_TURNS[base];
    return parts ? parts.flatMap((part) => Array.from({ length: part.amount }, () => part.base)) : [base];
  })) {
    if (FACE_BASES.has(base)) {
      result.push({ base: frame[base as FaceBase], amount: 1 });
    } else {
      const mapping = AFTER_ROTATION[base as 'x' | 'y' | 'z'];
      const next = { ...frame };
      for (const [face, from] of Object.entries(mapping) as [FaceBase, FaceBase][]) {
        next[face] = frame[from];
      }
      frame = next;
    }
  }
  return simplifyMoves(result);
}

export function formatMove(move: Move): string {
  const suffix = move.amount === 1 ? '' : move.amount === 2 ? '2' : "'";
  return move.base + suffix;
}

export function formatMoves(moves: Move[]): string {
  return moves.map(formatMove).join(' ');
}

// Counts moves in the slice turn metric: every turn counts as one and rotations count as zero.
export function moveCount(moves: Move[]): number {
  return moves.filter((move) => !ROTATIONS.has(move.base)).length;
}

export function isUTurn(move: Move): boolean {
  return move.base === 'U';
}
