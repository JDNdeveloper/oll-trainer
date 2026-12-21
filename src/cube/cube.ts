// A 3x3 cube simulator. Each sticker has a position and a facing direction in 3D, and a move
// rotates every sticker in the turned layers. This one model covers face turns, wide turns,
// slices and whole-cube rotations.
//
// Axes: +x points to R, +y points to U, +z points to F. Each coordinate is -1, 0 or 1.

import type { Move, MoveBase } from './notation.ts';

export type Face = 'U' | 'D' | 'L' | 'R' | 'F' | 'B';

type Vector = [number, number, number];

export interface Sticker {
  position: Vector;
  normal: Vector;
  // The face this sticker started on, which stands in for its color.
  color: Face;
}

export type CubeState = Sticker[];

const FACE_NORMALS: Record<Face, Vector> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  R: [1, 0, 0],
  L: [-1, 0, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
};

export const FACES: Face[] = ['U', 'D', 'L', 'R', 'F', 'B'];

export function solvedCube(): CubeState {
  const stickers: CubeState = [];
  for (const face of FACES) {
    const normal = FACE_NORMALS[face];
    const axis = normal.findIndex((value) => value !== 0);
    for (const a of [-1, 0, 1]) {
      for (const b of [-1, 0, 1]) {
        const position: Vector = [0, 0, 0];
        position[axis] = normal[axis];
        const others = [0, 1, 2].filter((index) => index !== axis);
        position[others[0]] = a;
        position[others[1]] = b;
        stickers.push({ position, normal: [...normal] as Vector, color: face });
      }
    }
  }
  return stickers;
}

interface MoveDefinition {
  // 0 for x, 1 for y, 2 for z.
  axis: 0 | 1 | 2;
  // Turns by +90 degrees about the axis (counterclockwise seen from the positive end) when 1,
  // and by -90 degrees when -1.
  direction: 1 | -1;
  layers: number[];
}

const ALL_LAYERS = [-1, 0, 1];

// Each clockwise turn, seen from the face it is named after.
const MOVE_DEFINITIONS: Record<MoveBase, MoveDefinition> = {
  R: { axis: 0, direction: -1, layers: [1] },
  L: { axis: 0, direction: 1, layers: [-1] },
  U: { axis: 1, direction: -1, layers: [1] },
  D: { axis: 1, direction: 1, layers: [-1] },
  F: { axis: 2, direction: -1, layers: [1] },
  B: { axis: 2, direction: 1, layers: [-1] },
  r: { axis: 0, direction: -1, layers: [0, 1] },
  l: { axis: 0, direction: 1, layers: [-1, 0] },
  u: { axis: 1, direction: -1, layers: [0, 1] },
  d: { axis: 1, direction: 1, layers: [-1, 0] },
  f: { axis: 2, direction: -1, layers: [0, 1] },
  b: { axis: 2, direction: 1, layers: [-1, 0] },
  M: { axis: 0, direction: 1, layers: [0] },
  E: { axis: 1, direction: 1, layers: [0] },
  S: { axis: 2, direction: -1, layers: [0] },
  x: { axis: 0, direction: -1, layers: ALL_LAYERS },
  y: { axis: 1, direction: -1, layers: ALL_LAYERS },
  z: { axis: 2, direction: -1, layers: ALL_LAYERS },
};

function rotateVector(vector: Vector, axis: 0 | 1 | 2, direction: 1 | -1): Vector {
  const [x, y, z] = vector;
  // These are 90-degree rotations by the right-hand rule.
  if (axis === 0) {
    return direction === 1 ? [x, -z, y] : [x, z, -y];
  }
  if (axis === 1) {
    return direction === 1 ? [z, y, -x] : [-z, y, x];
  }
  return direction === 1 ? [-y, x, z] : [y, -x, z];
}

export function applyMove(state: CubeState, move: Move): CubeState {
  const definition = MOVE_DEFINITIONS[move.base];
  return state.map((sticker) => {
    if (!definition.layers.includes(sticker.position[definition.axis])) {
      return sticker;
    }
    let { position, normal } = sticker;
    for (let turn = 0; turn < move.amount; turn++) {
      position = rotateVector(position, definition.axis, definition.direction);
      normal = rotateVector(normal, definition.axis, definition.direction);
    }
    return { position, normal, color: sticker.color };
  });
}

export function applyMoves(state: CubeState, moves: Move[]): CubeState {
  return moves.reduce(applyMove, state);
}

function vectorKey(position: Vector, normal: Vector): string {
  return `${position.join(',')}|${normal.join(',')}`;
}

// Maps each sticker slot (position and facing) to the color in it.
export function colorMap(state: CubeState): Map<string, Face> {
  const map = new Map<string, Face>();
  for (const sticker of state) {
    map.set(vectorKey(sticker.position, sticker.normal), sticker.color);
  }
  return map;
}

export function colorAt(map: Map<string, Face>, position: Vector, normal: Vector): Face {
  const color = map.get(vectorKey(position, normal));
  if (!color) {
    throw new Error(`No sticker at ${vectorKey(position, normal)}`);
  }
  return color;
}

function centerColor(state: CubeState, face: Face): Face {
  const normal = FACE_NORMALS[face];
  return colorAt(colorMap(state), normal, normal);
}

// Every whole-cube orientation, as a short rotation sequence from the starting orientation.
const ORIENTATION_ROTATIONS: Move[][] = (() => {
  const result: Move[][] = [];
  const firstSteps: Move[][] = [
    [],
    [{ base: 'x', amount: 1 }],
    [{ base: 'x', amount: 2 }],
    [{ base: 'x', amount: 3 }],
    [{ base: 'z', amount: 1 }],
    [{ base: 'z', amount: 3 }],
  ];
  for (const first of firstSteps) {
    for (let turns = 0; turns < 4; turns++) {
      const spin: Move[] = turns === 0 ? [] : [{ base: 'y', amount: turns as 1 | 2 | 3 }];
      result.push([...first, ...spin]);
    }
  }
  return result;
})();

// Rotates the whole cube so the U and F centers are back in their starting places. Algs with
// wide or slice moves can leave the cube rotated, and the rotation does not change the state.
export function normalizeOrientation(state: CubeState): CubeState {
  for (const rotation of ORIENTATION_ROTATIONS) {
    const candidate = applyMoves(state, rotation);
    if (centerColor(candidate, 'U') === 'U' && centerColor(candidate, 'F') === 'F') {
      return candidate;
    }
  }
  throw new Error('No orientation puts the centers back');
}

// True when the bottom two layers match their centers. The top layer may be in any state.
export function isFirstTwoLayersSolved(state: CubeState): boolean {
  const map = colorMap(state);
  for (const sticker of state) {
    if (sticker.position[1] === 1) {
      continue;
    }
    if (colorAt(map, sticker.normal, sticker.normal) !== sticker.color) {
      return false;
    }
  }
  return true;
}
