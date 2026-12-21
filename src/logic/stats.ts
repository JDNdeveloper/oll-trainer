// Per-case solve statistics.

import type { TimeEntry } from '../state/store.ts';

export interface CaseStats {
  count: number;
  best?: number;
  // The mean of the last 12 solves without the best and worst. Absent with fewer than 12 solves.
  averageOfTwelve?: number;
  // The plain mean of all solves, shown when there are too few for an average of 12.
  mean?: number;
}

export function caseStats(times: TimeEntry[]): CaseStats {
  const values = times.map((entry) => entry.milliseconds);
  if (values.length === 0) {
    return { count: 0 };
  }
  const stats: CaseStats = {
    count: values.length,
    best: Math.min(...values),
    mean: values.reduce((sum, value) => sum + value, 0) / values.length,
  };
  if (values.length >= 12) {
    const lastTwelve = values.slice(-12).sort((a, b) => a - b).slice(1, -1);
    stats.averageOfTwelve = lastTwelve.reduce((sum, value) => sum + value, 0) / lastTwelve.length;
  }
  return stats;
}

// The number used to sort cases from slowest to fastest: the average of 12 when there is one,
// else the mean. Cases with no solves sort last.
export function slownessKey(stats: CaseStats): number {
  return stats.averageOfTwelve ?? stats.mean ?? -1;
}
