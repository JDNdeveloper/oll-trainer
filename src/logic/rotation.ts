// Works out which cases are still to come in the Rotation weighting mode.

// Returns the pool cases that have not come up in the current round. A round ends once every pool
// case has come up, and the whole pool is returned at the start of each round. Rounds are replayed
// from the history on each call, so they stay correct when the pool or the history changes.
export function casesLeftInRound(pool: number[], history: number[]): number[] {
  const left = new Set(pool);
  for (const caseNumber of history) {
    left.delete(caseNumber);
    if (left.size === 0) {
      for (const number of pool) {
        left.add(number);
      }
    }
  }
  return pool.filter((number) => left.has(number));
}
