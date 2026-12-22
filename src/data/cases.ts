// The 57 OLL cases, in the order and groups of JPerm's video.
//
// `cases.json` holds data read from the video "[New] Rubik's Cube: All 57 OLL Algorithms &
// Finger Tricks": each case's alg and the seconds where its segment starts and ends. The
// alternates and probabilities come from https://jperm.net/algs/oll, and the Badmephisto algs
// from Badmephisto's OLL page. docs/video_mapping.md describes how the data was gathered.

import caseList from './cases.json';

export const VIDEO_ID = 'vU6HsK3hvQs';

export interface OllCase {
  number: number;
  group: string;
  videoStart: number;
  videoEnd: number;
  // The alg shown in the video, which is the default alg.
  videoAlg: string;
  // Other algs from JPerm's site for the same case. Some start with a rotation or a U turn.
  alternates: string[];
  // Badmephisto's algs for the same case. Some start with a rotation.
  badmephistoAlgs: string[];
  // Relative frequency in real solves, out of PROBABILITY_TOTAL.
  probability: number;
}

// The cases' probabilities add up to 215. The remaining 1 is a last layer that is already oriented.
export const PROBABILITY_TOTAL = 216;

export const CASES: OllCase[] = caseList;

export const CASES_BY_NUMBER = new Map<number, OllCase>(CASES.map((ollCase) => [ollCase.number, ollCase]));

export const GROUPS: string[] = [...new Set(CASES.map((ollCase) => ollCase.group))];

export function casesInGroup(group: string): OllCase[] {
  return CASES.filter((ollCase) => ollCase.group === group);
}

export function getCase(number: number): OllCase {
  const ollCase = CASES_BY_NUMBER.get(number);
  if (!ollCase) {
    throw new Error(`Unknown OLL ${number}`);
  }
  return ollCase;
}
