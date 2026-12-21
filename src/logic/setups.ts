// Setup sequences: moves that create a case on a cube whose top layer is solved.
//
// Both setup modes ignore how the top layer ends up turned. If the result needs a U turn to
// match the diagram, the person does it themselves, so no setup is padded with U turns.

import { CASES } from '../data/cases.ts';
import { canonicalPattern, patternAfterMoves, type Pattern } from '../cube/oll.ts';
import { invertMoves, moveCount, parseAlg, simplifyMoves, toFaceTurns, type Move } from '../cube/notation.ts';
import { caseForPattern } from './algs.ts';

export interface SetupStep {
  // The case whose alg this step performs.
  caseNumber: number;
  moves: Move[];
}

export type Setup =
  | { kind: 'shortest'; moves: Move[] }
  // `steps` holds one OLL alg, or two when no single alg creates the case.
  | { kind: 'oll'; steps: SetupStep[] }
  // Used in OLL mode when no single alg or pair of algs creates the case.
  | { kind: 'fallback'; moves: Move[] };

// Everything the setup search needs to know about one case.
export interface CaseAlgInfo {
  caseNumber: number;
  // The alg used everywhere on the site (custom if valid, else the video's), parsed.
  moves: Move[];
  // True when the case is learning or finished.
  known: boolean;
}

function canonicalAfter(moves: Move[]): Pattern | null {
  const pattern = patternAfterMoves(moves);
  return pattern ? canonicalPattern(pattern) : null;
}

const canonicalCache = new Map<string, Pattern | null>();

function cachedCanonicalAfter(moves: Move[]): Pattern | null {
  const key = moves.map((move) => move.base + move.amount).join('');
  if (!canonicalCache.has(key)) {
    canonicalCache.set(key, canonicalAfter(moves));
  }
  return canonicalCache.get(key)!;
}

// Every alg the site knows: the video's, JPerm's alternates, Badmephisto's algs, and the
// person's current algs.
function knownAlgs(current: CaseAlgInfo[]): Move[][] {
  const result: Move[][] = current.map((info) => info.moves);
  for (const ollCase of CASES) {
    for (const text of [ollCase.videoAlg, ...ollCase.alternates, ...ollCase.badmephistoAlgs]) {
      const parsed = parseAlg(text);
      if (!parsed.error) {
        result.push(parsed.moves);
      }
    }
  }
  return result;
}

// The fewest moves that create the target case from a solved top layer. Candidates are every
// known alg run backwards or forwards, which covers the inverse of the case's own algs. Setups
// use only U, D, L, R, F and B turns, like a scramble, so wide moves, slices and rotations in
// the algs are rewritten as face turns.
export function shortestSetup(target: number, current: CaseAlgInfo[]): Move[] {
  const targetCanonical = canonicalPatternOfCase(target);
  let best: Move[] | null = null;
  const consider = (moves: Move[]) => {
    const trimmed = trimRotationsAndUTurns(toFaceTurns(moves));
    if (best && moveCount(trimmed) >= moveCount(best)) {
      return;
    }
    if (cachedCanonicalAfter(trimmed) === targetCanonical) {
      best = trimmed;
    }
  };
  // The person's own alg for the target goes first, so it wins ties with other algs.
  const own = current.find((info) => info.caseNumber === target);
  if (own) {
    consider(invertMoves(own.moves));
  }
  for (const moves of knownAlgs(current)) {
    consider(invertMoves(moves));
    consider(moves);
  }
  if (!best) {
    throw new Error(`No setup found for OLL ${target}`);
  }
  return best;
}

// U turns and y rotations at either end of a setup only change how the top layer ends up turned,
// not which case it creates, so they are dropped. Rotations in the middle are kept because they
// change what the later moves do.
function trimRotationsAndUTurns(moves: Move[]): Move[] {
  const isDroppable = (move: Move) => move.base === 'U' || move.base === 'y';
  let start = 0;
  let end = moves.length;
  while (start < end && isDroppable(moves[start])) {
    start++;
  }
  while (end > start && isDroppable(moves[end - 1])) {
    end--;
  }
  return simplifyMoves(moves.slice(start, end));
}

const CANONICAL_BY_CASE = new Map<number, Pattern>();

function canonicalPatternOfCase(number: number): Pattern {
  if (!CANONICAL_BY_CASE.has(number)) {
    const ollCase = CASES.find((entry) => entry.number === number)!;
    const pattern = patternAfterMoves(invertMoves(parseAlg(ollCase.videoAlg).moves))!;
    CANONICAL_BY_CASE.set(number, canonicalPattern(pattern));
  }
  return CANONICAL_BY_CASE.get(number)!;
}

export interface OllSetupOptions {
  // Picks among equally good matches. Defaults to Math.random.
  random?: () => number;
}

// Setups made of other cases' algs, grouped by the case they create.
interface OllMatchTable {
  singles: Map<number, number[]>;
  pairs: Map<number, [number, number][]>;
}

let matchTableKey = '';
let matchTable: OllMatchTable | null = null;

function buildMatchTable(current: CaseAlgInfo[]): OllMatchTable {
  const key = current.map((info) => `${info.caseNumber}:${info.moves.map((move) => move.base + move.amount).join('')}`).join('|');
  if (matchTable && key === matchTableKey) {
    return matchTable;
  }
  const singles = new Map<number, number[]>();
  const pairs = new Map<number, [number, number][]>();
  const add = <T>(map: Map<number, T[]>, caseNumber: number | undefined, value: T) => {
    if (caseNumber === undefined) {
      return;
    }
    map.set(caseNumber, [...(map.get(caseNumber) ?? []), value]);
  };
  for (const first of current) {
    add(singles, caseForPattern(patternAfterMoves(first.moves)), first.caseNumber);
    for (const second of current) {
      const pattern = patternAfterMoves([...first.moves, ...second.moves]);
      add(pairs, caseForPattern(pattern), [first.caseNumber, second.caseNumber]);
    }
  }
  matchTableKey = key;
  matchTable = { singles, pairs };
  return matchTable;
}

// Builds the table of OLL alg setups ahead of time, since the first build takes a moment.
export function prepareOllSetups(current: CaseAlgInfo[]): void {
  buildMatchTable(current);
}

function pickPreferred<T>(options: T[], score: (option: T) => number, random: () => number): T | undefined {
  if (options.length === 0) {
    return undefined;
  }
  const best = Math.max(...options.map(score));
  const top = options.filter((option) => score(option) === best);
  return top[Math.floor(random() * top.length)];
}

// A setup that performs other cases' algs, so one attempt practices two algs. Algs for learning
// and finished cases are preferred.
export function ollSetup(target: number, current: CaseAlgInfo[], options: OllSetupOptions = {}): Setup {
  const random = options.random ?? Math.random;
  const table = buildMatchTable(current);
  const byCase = new Map(current.map((info) => [info.caseNumber, info]));
  const knownScore = (caseNumber: number) => (byCase.get(caseNumber)?.known ? 1 : 0);

  const singles = (table.singles.get(target) ?? []).filter((caseNumber) => caseNumber !== target);
  const single = pickPreferred(singles, knownScore, random);
  if (single !== undefined) {
    return { kind: 'oll', steps: [{ caseNumber: single, moves: byCase.get(single)!.moves }] };
  }
  const pairs = (table.pairs.get(target) ?? []).filter(([first, second]) => first !== target && second !== target);
  const pair = pickPreferred(pairs, ([first, second]) => knownScore(first) + knownScore(second), random);
  if (pair) {
    return {
      kind: 'oll',
      steps: pair.map((caseNumber) => ({ caseNumber, moves: byCase.get(caseNumber)!.moves })),
    };
  }
  return { kind: 'fallback', moves: shortestSetup(target, current) };
}

export function makeSetup(mode: 'shortest' | 'oll', target: number, current: CaseAlgInfo[], options: OllSetupOptions = {}): Setup {
  if (mode === 'shortest') {
    return { kind: 'shortest', moves: shortestSetup(target, current) };
  }
  return ollSetup(target, current, options);
}
