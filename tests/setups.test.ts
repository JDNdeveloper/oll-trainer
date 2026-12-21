import { describe, expect, it } from 'vitest';
import { CASES } from '../src/data/cases.ts';
import { parseAlg, moveCount, toFaceTurns } from '../src/cube/notation.ts';
import { patternAfterMoves } from '../src/cube/oll.ts';
import { caseForPattern } from '../src/logic/algs.ts';
import { ollSetup, shortestSetup, type CaseAlgInfo } from '../src/logic/setups.ts';

const defaults: CaseAlgInfo[] = CASES.map((ollCase) => ({
  caseNumber: ollCase.number,
  moves: parseAlg(ollCase.videoAlg).moves,
  known: false,
}));

describe('shortestSetup', () => {
  it('creates the target case for every case', () => {
    for (const ollCase of CASES) {
      const setup = shortestSetup(ollCase.number, defaults);
      expect(caseForPattern(patternAfterMoves(setup))).toBe(ollCase.number);
      expect(moveCount(setup)).toBeLessThanOrEqual(moveCount(toFaceTurns(parseAlg(ollCase.videoAlg).moves)));
    }
  });

  it('uses only U, D, L, R, F and B turns', () => {
    for (const ollCase of CASES) {
      const setup = shortestSetup(ollCase.number, defaults);
      expect(setup.every((move) => 'UDLRFB'.includes(move.base))).toBe(true);
    }
  });
});

describe('ollSetup', () => {
  it('creates the target case for every case with the default algs', () => {
    for (const ollCase of CASES) {
      const setup = ollSetup(ollCase.number, defaults, { random: () => 0 });
      // The default algs reach every case with one or two OLL algs, so the fallback is never needed.
      expect(setup.kind).toBe('oll');
      const moves = setup.kind === 'oll' ? setup.steps.flatMap((step) => step.moves) : setup.moves;
      expect(caseForPattern(patternAfterMoves(moves))).toBe(ollCase.number);
    }
  });

  it('prefers algs for known cases', () => {
    const known = defaults.map((info) => ({ ...info, known: info.caseNumber === 45 }));
    const options = CASES.map((ollCase) => ollSetup(ollCase.number, known, { random: () => 0 }));
    const usesKnown = options.filter((setup) => setup.kind === 'oll' && setup.steps.some((step) => step.caseNumber === 45));
    expect(usesKnown.length).toBeGreaterThan(0);
  });
});
