// OLL patterns: which top-layer stickers show the top color, as seen from above.

import {
  applyMoves,
  colorAt,
  colorMap,
  isFirstTwoLayersSolved,
  normalizeOrientation,
  solvedCube,
  type CubeState,
} from './cube.ts';
import { invertMoves, type Move } from './notation.ts';

// A 5x5 grid seen from above with F at the bottom, read row by row. The inner 3x3 is the U face,
// and the outer ring holds the top-layer stickers on the sides. Corner cells are always '.'.
// Other cells are '1' when the sticker shows the top color and '0' when it does not.
export type Pattern = string;

const GRID_SIZE = 5;

function cellIndex(row: number, column: number): number {
  return row * GRID_SIZE + column;
}

export function patternFromState(state: CubeState): Pattern {
  const map = colorMap(state);
  const cells = new Array<string>(GRID_SIZE * GRID_SIZE).fill('.');
  const mark = (row: number, column: number, position: [number, number, number], normal: [number, number, number]) => {
    cells[cellIndex(row, column)] = colorAt(map, position, normal) === 'U' ? '1' : '0';
  };
  for (const x of [-1, 0, 1]) {
    for (const z of [-1, 0, 1]) {
      mark(z + 2, x + 2, [x, 1, z], [0, 1, 0]);
    }
    mark(4, x + 2, [x, 1, 1], [0, 0, 1]);
    mark(0, x + 2, [x, 1, -1], [0, 0, -1]);
  }
  for (const z of [-1, 0, 1]) {
    mark(z + 2, 4, [1, 1, z], [1, 0, 0]);
    mark(z + 2, 0, [-1, 1, z], [-1, 0, 0]);
  }
  return cells.join('');
}

// Rotates a pattern the way a U turn rotates the top layer (clockwise seen from above).
export function rotatePattern(pattern: Pattern, turns = 1): Pattern {
  let result = pattern;
  for (let turn = 0; turn < ((turns % 4) + 4) % 4; turn++) {
    const cells = new Array<string>(GRID_SIZE * GRID_SIZE);
    for (let row = 0; row < GRID_SIZE; row++) {
      for (let column = 0; column < GRID_SIZE; column++) {
        cells[cellIndex(column, GRID_SIZE - 1 - row)] = result[cellIndex(row, column)];
      }
    }
    result = cells.join('');
  }
  return result;
}

// The same key for every rotation of a pattern, so cases can be matched ignoring the top layer's turn.
export function canonicalPattern(pattern: Pattern): Pattern {
  let best = pattern;
  for (let turns = 1; turns < 4; turns++) {
    const rotated = rotatePattern(pattern, turns);
    if (rotated < best) {
      best = rotated;
    }
  }
  return best;
}

export const SOLVED_PATTERN: Pattern = patternFromState(solvedCube());


// The pattern made by applying moves to a solved cube, or null if F2L ends up broken.
export function patternAfterMoves(moves: Move[]): Pattern | null {
  const state = normalizeOrientation(applyMoves(solvedCube(), moves));
  if (!isFirstTwoLayersSolved(state)) {
    return null;
  }
  return patternFromState(state);
}

// The pattern an alg solves, in the exact orientation the alg expects. Null if the alg breaks F2L.
export function patternSolvedBy(moves: Move[]): Pattern | null {
  return patternAfterMoves(invertMoves(moves));
}
