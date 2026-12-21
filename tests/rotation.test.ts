import { describe, expect, it } from 'vitest';
import { casesLeftInRound } from '../src/logic/rotation.ts';

describe('casesLeftInRound', () => {
  it('leaves out cases that already came up in the current round', () => {
    expect(casesLeftInRound([1, 2, 3], [2])).toEqual([1, 3]);
  });

  it('starts a new round once every case has come up', () => {
    expect(casesLeftInRound([1, 2, 3], [2, 1, 3])).toEqual([1, 2, 3]);
    expect(casesLeftInRound([1, 2, 3], [2, 1, 3, 1])).toEqual([2, 3]);
  });

  // A case added after several rounds must not be repeated to catch up with the others.
  it('brings up a case added to the pool only once per round', () => {
    expect(casesLeftInRound([1, 2, 3], [1, 2, 2, 1])).toEqual([3]);
    expect(casesLeftInRound([1, 2, 3], [1, 2, 2, 1, 3])).toEqual([1, 2, 3]);
  });
});
