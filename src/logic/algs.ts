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
    // Rewrites the leading U turn in place, keeping the rest of the user's text (and its brackets,
    // including one the U turn sits in) as typed.
    const normalized = text.replace(/[’‘′`´]/g, "'");
    const match = /^(\s*[(\[]*\s*)U\d*'?\d*(?![w\d'])/.exec(normalized);
    if (match) {
      const merged = formatMoves(simplifyMoves([lead, first]));
      const rest = normalized.slice(match[0].length);
      const result = `${match[1]}${merged}${rest}`
        // A U turn that cancels out can leave an empty bracket or a space after an opening one.
        .replace(/[(\[]\s*[)\]]/g, '')
        .replace(/([(\[])\s+/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
      if (formatMoves(simplifyMoves(parseAlg(result).moves)) === formatMoves(simplifyMoves([lead, ...parsed.moves]))) {
        return result;
      }
    }
    return formatMoves(simplifyMoves([lead, ...parsed.moves]));
  }
  return `${formatMoves([lead])} ${text.trim()}`;
}

// Drops the y rotations an alg starts with. The diagram is the pattern the alg solves, so it turns to
// show the case the way the cube is held after the rotation, and the alg starts with its first turn.
export function dropLeadingRotation(text: string): string {
  const parsed = parseAlg(text);
  if (parsed.error || parsed.moves[0]?.base !== 'y') {
    return text;
  }
  const normalized = text.replace(/[’‘′`´]/g, "'");
  // Keeps the rest of the user's text (and its brackets) as typed when the rotations are not inside a bracket.
  const match = /^(\s*y\s*(\d*)('?)(\d*))+\s*/.exec(normalized);
  if (match) {
    const rest = normalized.slice(match[0].length);
    if (parseAlg(rest).moves[0]?.base !== 'y') {
      return rest.trim();
    }
  }
  const firstTurn = parsed.moves.findIndex((move) => move.base !== 'y');
  return formatMoves(firstTurn === -1 ? [] : parsed.moves.slice(firstTurn));
}

export function patternRotations(pattern: Pattern): Pattern[] {
  return [0, 1, 2, 3].map((turns) => rotatePattern(pattern, turns));
}
