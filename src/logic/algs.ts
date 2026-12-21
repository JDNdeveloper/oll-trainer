// Checks algs against the cases they are meant to solve.

import { CASES, type OllCase } from '../data/cases.ts';
import { canonicalPattern, patternSolvedBy, rotatePattern, type Pattern } from '../cube/oll.ts';
import { parseAlg, simplifyMoves, formatMoves, type Move } from '../cube/notation.ts';

export interface AlgCheck {
  text: string;
  moves: Move[];
  // Set when the text cannot be parsed or the alg does not solve the case.
  error?: string;
  // The pattern the alg solves, in the orientation it expects. Null when it solves nothing.
  pattern: Pattern | null;
}

// The canonical pattern of each case, built from the video's algs.
const CANONICAL_BY_CASE = new Map<number, Pattern>();
const CASE_BY_CANONICAL = new Map<Pattern, number>();
for (const ollCase of CASES) {
  const pattern = patternSolvedBy(parseAlg(ollCase.videoAlg).moves);
  if (!pattern) {
    throw new Error(`The video alg for OLL ${ollCase.number} does not keep F2L solved`);
  }
  const canonical = canonicalPattern(pattern);
  CANONICAL_BY_CASE.set(ollCase.number, canonical);
  CASE_BY_CANONICAL.set(canonical, ollCase.number);
}

export function caseForPattern(pattern: Pattern | null): number | undefined {
  return pattern ? CASE_BY_CANONICAL.get(canonicalPattern(pattern)) : undefined;
}

// The case's pattern in the orientation its video alg expects.
export function defaultPattern(ollCase: OllCase): Pattern {
  return patternSolvedBy(parseAlg(ollCase.videoAlg).moves)!;
}

export function checkAlg(text: string, caseNumber: number): AlgCheck {
  const parsed = parseAlg(text);
  if (parsed.error) {
    return { text, moves: parsed.moves, error: parsed.error, pattern: null };
  }
  if (parsed.moves.length === 0) {
    return { text, moves: [], error: 'The alg is empty', pattern: null };
  }
  const pattern = patternSolvedBy(parsed.moves);
  if (!pattern) {
    return { text, moves: parsed.moves, error: 'This alg breaks the first two layers', pattern: null };
  }
  const solvedCase = caseForPattern(pattern);
  if (solvedCase !== caseNumber) {
    const solvedText = solvedCase ? `OLL ${solvedCase}` : 'no OLL case';
    return { text, moves: parsed.moves, error: `This alg solves ${solvedText}, not OLL ${caseNumber}`, pattern };
  }
  return { text, moves: parsed.moves, pattern };
}

// Turns the case diagram by U turns (clockwise seen from above) and changes the alg to match.
// The alg gets a leading U turn, which merges with any U turn it already starts with.
export function rotateAlg(text: string, turns: number): string {
  const parsed = parseAlg(text);
  const amount = (((-turns % 4) + 4) % 4) as 0 | 1 | 2 | 3;
  if (parsed.error || amount === 0) {
    return text;
  }
  const lead: Move = { base: 'U', amount: amount as 1 | 2 | 3 };
  const first = parsed.moves[0];
  if (first?.base === 'U') {
    // Rewrites the leading U turn, keeping the rest of the user's text (and its brackets) as typed.
    const match = /^\s*[(\[]?\s*U(\d*)('?)(\d*)\s*[)\]]?/.exec(text.replace(/[’‘′`´]/g, "'"));
    const merged = simplifyMoves([lead, first]);
    if (match && !/^\s*[(\[]/.test(text)) {
      const rest = text.replace(/[’‘′`´]/g, "'").slice(match[0].length).trim();
      return [formatMoves(merged), rest].filter(Boolean).join(' ');
    }
    return formatMoves(simplifyMoves([lead, ...parsed.moves]));
  }
  return `${formatMoves([lead])} ${text.trim()}`;
}

export function patternRotations(pattern: Pattern): Pattern[] {
  return [0, 1, 2, 3].map((turns) => rotatePattern(pattern, turns));
}
