// Builds src/data/cases.json from the video mapping and JPerm's and Badmephisto's alg lists.
// Run with: node --experimental-strip-types scripts/build_cases.ts
//
// Inputs, all in scripts/data/:
// - video_segments.json: [start second, end second, alg] for each case segment, read from the
//   video's frames.
//   Each alg is written as it appears on screen, with triggers in parentheses.
// - clip_exceptions.json: the OLL numbers whose clip starts a second earlier or ends a second later,
//   because the usual rounding would cut off a turn.
// - jperm_algs.json: each case's algs, group and probability, from https://jperm.net/algs/oll.
// - badmephisto_algs.json: each case's algs from Badmephisto's OLL page, by standard OLL number.
// The numbered alg list below is from the video's description.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseAlg, formatMoves } from '../src/cube/notation.ts';
import { patternSolvedBy, canonicalPattern } from '../src/cube/oll.ts';
const dataDirectory = fileURLToPath(new URL('./data/', import.meta.url));
const outputPath = fileURLToPath(new URL('../src/data/cases.json', import.meta.url));
const descriptionAlgs = `1: R U2' R2' F R F' U2' R' F R F'
2: L F L' U2 R U2' R' U2 L F' L'
3: r' R2 U R' U r U2' r' U M'
4: l L2' U' L U' l' U2 l U' M'
5: l' U2 L U L' U l
6: r U2' R' U' R U' r'
7: r U R' U R U2' r'
8: l' U' L U' L' U2 l
9: R U R' U' R' F R2 U R' U' F'
10: r R2' U2 R U R' U R U R r'
11: S' U2 R U R' U R U2' R' S
12: M' R' U' R U' R' U2 R U' R r'
13: F U R U' R2' F' R U R U' R'
14: R' F R U R' F' R F U' F'
15: l' U' l L' U' L U l' U l
16: r U r' R U R' U' r U' r'
17: F R' F' R2 r' U R U' R' U' M'
18: r U R' U R U2' r2 U' R U' R' U2' r
19: r' R U R U R' U' M' R' F R F'
20: r U R' U' M2 U R U' R' U' M'
21: R U R' U R U' R' U R U2' R'
22: R U2' R2' U' R2 U' R2' U2' R
23: R2 D R' U2 R D' R' U2 R'
24: r U R' U' r' F R F'
25: F R' F' r U R U' r'
26: R U2' R' U' R U' R'
27: R U R' U R U2 R'
28: r U R' U' r' R U R U' R'
29: l D l' U l D' l2' U l U' l' U' l
30: r' D' r U' r' D r2 U' r' U r U r'
31: R' U' F U R U' R' F' R
32: L U F' U' L' U L F L'
33: R U R' U' R' F R F'
34: f R f' U' r' U' R U M'
35: R U2' R2' F R F' R U2' R'
36: L' U' L U' L' U L U L F' L' F
37: F R' F' R U R U' R'
38: R U R' U R U' R' U' R' F R F'
39: f' L F L' U' L' U L S
40: f R' F' R U R U' R' S'
41: R U R' U R U2 R' F R U R' U' F'
42: R' F R F' R' F R F' R U R' U' R U R'
43: R' U' F' U F R
44: F U R U' R' F'
45: F R U R' U' F'
46: R' U' R' F R F' U R
47: F R' F' R U2 R U' R' U R U2 R'
48: F R U R' U' R U R' U' F'
49: r U' r2' U r2 U r2' U' r
50: l' U l2 U' l2' U' l2 U l'
51: F U R U' R' U R U' R' F'
52: R' F' U' F U' R U R' U R
53: l' U' L U' L' U L U' L' U2 l
54: r U R' U R U' R' U R U2 r'
55: R' F U R U' R2' F' R2 U R' U' R
56: r U r' U R U' R' U R U' M' U' r'
57: R U R' U' M' U R U' r'`;
// Chapter titles from the video description, with the second each chapter starts.
const chapters: [number, string][] = [
  [8, 'All Edges Oriented'],
  [95, 'All Corners Oriented'],
  [120, 'T Shapes'],
  [143, 'W Shapes'],
  [172, 'Square Shapes'],
  [193, 'P Shapes'],
  [236, 'Fish Shapes'],
  [288, 'C Shapes'],
  [315, 'Small Lightning Bolts'],
  [362, 'Big Lightning Bolts'],
  [390, 'Small L Shapes'],
  [472, 'Knight Move Shapes'],
  [528, 'I Shapes'],
  [588, 'Cactus/Awkward Shapes'],
  [653, 'No Edges Oriented'],
];
// YouTube's player stops up to about 0.1 seconds after the end time it is given.
const PLAYER_STOP_DELAY_SECONDS = 0.15;

interface JpermCase {
  n: number;
  algs: string[];
  group: string;
  prob: number;
}

// Numbers each case by the pattern its description alg solves.
const caseByCanonical = new Map<string, number>();
const videoAlgs = new Map<number, string>();
for (const line of descriptionAlgs.split('\n')) {
  const [numberText, alg] = line.split(/:\s*/);
  const number = Number(numberText);
  const pattern = patternSolvedBy(parseAlg(alg).moves);
  if (!pattern) {
    throw new Error(`The description alg for OLL ${number} breaks F2L`);
  }
  const canonical = canonicalPattern(pattern);
  if (caseByCanonical.has(canonical)) {
    throw new Error(`OLL ${number} and OLL ${caseByCanonical.get(canonical)} solve the same pattern`);
  }
  caseByCanonical.set(canonical, number);
  videoAlgs.set(number, alg.trim());
}

// The case an alg solves, or a description of why it solves none.
function identify(alg: string): number | string {
  const parsed = parseAlg(alg);
  if (parsed.error) {
    return `parse error: ${parsed.error}`;
  }
  const pattern = patternSolvedBy(parsed.moves);
  if (!pattern) {
    return 'breaks F2L';
  }
  return caseByCanonical.get(canonicalPattern(pattern)) ?? 'no OLL case';
}

const problems: string[] = [];
const jperm: JpermCase[] = JSON.parse(readFileSync(dataDirectory + 'jperm_algs.json', 'utf8'));
for (const entry of jperm) {
  for (const alg of entry.algs) {
    const solved = identify(alg);
    if (solved !== entry.n) {
      problems.push(`JPerm alg for OLL ${entry.n} (${alg}) solves ${solved}`);
    }
  }
}

const badmephisto: { n: number; algs: string[] }[] = JSON.parse(readFileSync(dataDirectory + 'badmephisto_algs.json', 'utf8'));
for (const entry of badmephisto) {
  for (const alg of entry.algs) {
    const solved = identify(alg);
    if (solved !== entry.n) {
      problems.push(`Badmephisto alg for OLL ${entry.n} (${alg}) solves ${solved}`);
    }
  }
}

const segments: [number, number, string][] = JSON.parse(readFileSync(dataDirectory + 'video_segments.json', 'utf8'));
const timesByCase = new Map<number, { start: number; end: number }>();
const videoOrder: number[] = [];
const onScreenAlgs = new Map<number, string>();
for (const [start, end, alg] of segments) {
  const solved = identify(alg);
  if (typeof solved !== 'number') {
    problems.push(`Segment at ${start}s (${alg}) solves ${solved}`);
    continue;
  }
  if (timesByCase.has(solved)) {
    problems.push(`OLL ${solved} has two segments`);
  }
  // The on-screen alg must expect the same orientation as the description's alg.
  if (patternSolvedBy(parseAlg(videoAlgs.get(solved)!).moves) !== patternSolvedBy(parseAlg(alg).moves)) {
    problems.push(`Segment at ${start}s expects a different orientation than the description alg for OLL ${solved}`);
  }
  // The site shows the on-screen alg, which groups triggers in parentheses, so it must be the same
  // moves as the description's alg.
  if (formatMoves(parseAlg(videoAlgs.get(solved)!).moves) !== formatMoves(parseAlg(alg).moves)) {
    problems.push(`Segment at ${start}s (${alg}) is not the description alg for OLL ${solved}`);
  }
  timesByCase.set(solved, { start, end });
  onScreenAlgs.set(solved, alg);
  videoOrder.push(solved);
}
if (problems.length > 0) {
  throw new Error(`Data problems:\n${problems.join('\n')}`);
}

const clipExceptions: { startOneSecondEarlier: number[]; endOneSecondLater: number[] } = JSON.parse(
  readFileSync(dataDirectory + 'clip_exceptions.json', 'utf8'),
);

const cases = videoOrder.map((number) => {
  const { start, end } = timesByCase.get(number)!;
  const entry = jperm.find((candidate) => candidate.n === number)!;
  return {
    number,
    group: chapters.filter(([chapterStart]) => chapterStart <= start + 0.5).pop()![1],
    // Embeds only take whole seconds. Rounding the start up and the end down keeps the clip inside
    // this case's segment, even when the player stops slightly late. The exceptions are cases where
    // that would cut off a turn, which is worse than briefly showing the neighboring case.
    videoStart: Math.ceil(start) - (clipExceptions.startOneSecondEarlier.includes(number) ? 1 : 0),
    videoEnd: Math.floor(end - PLAYER_STOP_DELAY_SECONDS) + (clipExceptions.endOneSecondLater.includes(number) ? 1 : 0),
    videoAlg: onScreenAlgs.get(number),
    alternates: entry.algs,
    badmephistoAlgs: badmephisto.find((candidate) => candidate.n === number)?.algs ?? [],
    probability: entry.prob,
  };
});
writeFileSync(outputPath, JSON.stringify(cases, null, 2) + '\n');
console.log(`Wrote ${cases.length} cases to ${outputPath}`);
