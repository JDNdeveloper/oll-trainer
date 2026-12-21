// Where each alg the site knows comes from, and which source a person's alg matches.

import type { OllCase } from '../data/cases.ts';
import { formatMoves, parseAlg } from '../cube/notation.ts';
import { dropLeadingRotation } from './algs.ts';

export type AlgSource = 'JPerm video' | 'JPerm site' | 'Badmephisto' | 'Custom';

// Every alg the site knows for the case, in source priority order: an alg that more than one source
// has is labeled with the first of them.
function sourcedAlgs(ollCase: OllCase): { text: string; source: AlgSource }[] {
  return [
    { text: ollCase.videoAlg, source: 'JPerm video' },
    ...ollCase.alternates.map((text) => ({ text, source: 'JPerm site' as const })),
    ...ollCase.badmephistoAlgs.map((text) => ({ text, source: 'Badmephisto' as const })),
  ];
}

// The moves of an alg without its leading U turns and y rotations, which only change how the cube
// is held before the alg. Brackets and parentheses are not part of the moves either.
function movesIgnoringStart(text: string): string {
  const moves = parseAlg(text).moves;
  const first = moves.findIndex((move) => move.base !== 'U' && move.base !== 'y');
  return formatMoves(first === -1 ? [] : moves.slice(first));
}

// The highest-priority source whose alg is the same moves as this one, ignoring how the cube is held
// at the start, or "Custom" when no source has it.
export function algSource(ollCase: OllCase, text: string): AlgSource {
  const key = movesIgnoringStart(text);
  return sourcedAlgs(ollCase).find((sourced) => movesIgnoringStart(sourced.text) === key)?.source ?? 'Custom';
}

// The algs the editor offers to pick from. Each choice drops its leading y rotations, so its diagram
// shows how the cube is held for it, and choices that are then the same moves are listed once.
export function algChoices(ollCase: OllCase): { text: string; source: AlgSource }[] {
  const choices: { text: string; source: AlgSource }[] = [];
  const seenMoves = new Set<string>();
  for (const sourced of sourcedAlgs(ollCase)) {
    const text = dropLeadingRotation(sourced.text);
    const key = formatMoves(parseAlg(text).moves);
    if (!seenMoves.has(key)) {
      seenMoves.add(key);
      // The label uses the same matching as a saved alg, so picking a choice shows the same source.
      choices.push({ text, source: algSource(ollCase, text) });
    }
  }
  return choices;
}
