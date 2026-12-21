import { describe, expect, it } from 'vitest';
import { formatMoves, invertMoves, parseAlg, toFaceTurns } from '../src/cube/notation.ts';
import { applyMoves, solvedCube, normalizeOrientation, isFirstTwoLayersSolved } from '../src/cube/cube.ts';
import { patternAfterMoves, SOLVED_PATTERN } from '../src/cube/oll.ts';
import { CASES } from '../src/data/cases.ts';
import { caseForPattern, checkAlg, dropLeadingRotation, rotateAlg } from '../src/logic/algs.ts';
import { algSource } from '../src/logic/sources.ts';

describe('parseAlg', () => {
  it('accepts brackets, curly primes, wide notation and the capital I spelling of l', () => {
    const result = parseAlg("(Rw U R’ U') I2' R2'");
    expect(result.error).toBeUndefined();
    expect(formatMoves(result.moves)).toBe("r U R' U' l2 R2");
  });

  it('accepts moves written without spaces', () => {
    expect(formatMoves(parseAlg("RUR'U'").moves)).toBe("R U R' U'");
  });

  it('reports text that is not a move', () => {
    expect(parseAlg('R U Q').error).toMatch(/Unrecognized/);
  });
});

describe('cube simulator', () => {
  it('returns to solved after six sexy moves', () => {
    const moves = parseAlg("R U R' U' R U R' U' R U R' U' R U R' U' R U R' U' R U R' U'").moves;
    expect(patternAfterMoves(moves)).toBe(SOLVED_PATTERN);
  });

  it('treats wide moves as a face turn plus a slice', () => {
    const wide = normalizeOrientation(applyMoves(solvedCube(), parseAlg("r U r'").moves));
    const split = normalizeOrientation(applyMoves(solvedCube(), parseAlg("R M' U M R'").moves));
    expect(JSON.stringify(wide.map((s) => s.color + s.position + s.normal).sort())).toBe(
      JSON.stringify(split.map((s) => s.color + s.position + s.normal).sort()),
    );
  });

  // Every wide move, slice and rotation in the algs is rewritten, so this covers all of them.
  it('leaves the cube in the same state after rewriting any video, alternate or Badmephisto alg as face turns', () => {
    const key = (moves: ReturnType<typeof parseAlg>['moves']) =>
      JSON.stringify(normalizeOrientation(applyMoves(solvedCube(), moves)).map((s) => s.color + s.position + s.normal).sort());
    for (const ollCase of CASES) {
      for (const text of [ollCase.videoAlg, ...ollCase.alternates, ...ollCase.badmephistoAlgs]) {
        const moves = parseAlg(text).moves;
        const faceTurns = toFaceTurns(moves);
        expect(faceTurns.every((move) => 'UDLRFB'.includes(move.base))).toBe(true);
        expect(key(faceTurns)).toBe(key(moves));
      }
    }
  });

  it('keeps F2L solved for every video alg', () => {
    for (const ollCase of CASES) {
      const state = applyMoves(solvedCube(), invertMoves(parseAlg(ollCase.videoAlg).moves));
      expect(isFirstTwoLayersSolved(normalizeOrientation(state))).toBe(true);
    }
  });
});

describe('checkAlg', () => {
  it('accepts every alternate and Badmephisto alg for its case', () => {
    for (const ollCase of CASES) {
      for (const alg of [...ollCase.alternates, ...ollCase.badmephistoAlgs]) {
        expect(checkAlg(alg, ollCase.number).error).toBeUndefined();
      }
    }
  });

  it('names the case an alg actually solves', () => {
    expect(checkAlg("R U R' U R U2 R'", 26).error).toMatch(/solves OLL 27/);
  });

  it('keeps an alg valid after rotating it', () => {
    const rotated = rotateAlg("R U R' U R U2 R'", 1);
    expect(rotated).toBe("U' R U R' U R U2 R'");
    expect(checkAlg(rotated, 27).error).toBeUndefined();
    expect(rotateAlg(rotated, -1)).toBe("R U R' U R U2 R'");
  });

  it('keeps trigger parentheses when rotating an alg', () => {
    expect(rotateAlg("(r U R' U') (r' F R F')", 1)).toBe("U' (r U R' U') (r' F R F')");
    expect(rotateAlg("L F L' (U2 R U2' R' U2) L F' L'", 1)).toBe("U' L F L' (U2 R U2' R' U2) L F' L'");
    // The U turn inside the bracket merges with the new one, and the bracket stays.
    expect(rotateAlg("(U R U' R') F", -1)).toBe("(U2 R U' R') F");
    expect(rotateAlg("(U R U' R') F", 1)).toBe("(R U' R') F");
  });

  it('keeps every alternate and Badmephisto alg valid after dropping its leading rotations', () => {
    for (const ollCase of CASES) {
      for (const alg of [...ollCase.alternates, ...ollCase.badmephistoAlgs]) {
        const dropped = dropLeadingRotation(alg);
        expect(parseAlg(dropped).moves[0]?.base).not.toBe('y');
        expect(checkAlg(dropped, ollCase.number).error).toBeUndefined();
      }
    }
  });

  it('drops leading rotations while keeping the rest of the text as typed', () => {
    expect(dropLeadingRotation("y2 r' U2 (R U R' U') R")).toBe("r' U2 (R U R' U') R");
    expect(dropLeadingRotation("y y’ R U R'")).toBe("R U R'");
    expect(dropLeadingRotation("(y R U R')")).toBe("R U R'");
    expect(dropLeadingRotation("R U R' y")).toBe("R U R' y");
  });

  it('maps a pattern back to its case', () => {
    const pattern = patternAfterMoves(invertMoves(parseAlg("F R U R' U' F'").moves));
    expect(caseForPattern(pattern)).toBe(45);
  });
});

describe('algSource', () => {
  it('labels an alg that several sources have with the highest-priority source', () => {
    const ollCase = CASES.find((candidate) => candidate.number === 1)!;
    // Badmephisto's alg for OLL 1 is JPerm's site alg with trigger parentheses.
    expect(algSource(ollCase, ollCase.badmephistoAlgs[0])).toBe('JPerm site');
    expect(algSource(ollCase, `U ${ollCase.videoAlg}`)).toBe('JPerm video');
    expect(algSource(ollCase, "R U R' U'")).toBe('Custom');
  });
});
