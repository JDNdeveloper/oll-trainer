// The alg and diagram the site uses for each case, given the person's custom algs and statuses.

import { CASES, getCase } from '../data/cases.ts';
import type { Pattern } from '../cube/oll.ts';
import { store } from '../state/store.ts';
import { checkAlg, defaultPattern, type AlgCheck } from './algs.ts';
import type { CaseAlgInfo } from './setups.ts';

export interface CurrentAlg {
  // The text shown to the person: their custom alg if they have one, else the video's alg.
  text: string;
  isCustom: boolean;
  check: AlgCheck;
  // The alg used for setups. A custom alg that fails its check is not used, so this is the video's.
  usable: AlgCheck;
  // The diagram in the orientation of the usable alg.
  pattern: Pattern;
}

const checkCache = new Map<string, AlgCheck>();

function cachedCheck(text: string, caseNumber: number): AlgCheck {
  const key = `${caseNumber}|${text}`;
  if (!checkCache.has(key)) {
    checkCache.set(key, checkAlg(text, caseNumber));
  }
  return checkCache.get(key)!;
}

export function currentAlg(caseNumber: number): CurrentAlg {
  const ollCase = getCase(caseNumber);
  const custom = store.caseData(caseNumber).customAlg;
  const text = custom ?? ollCase.videoAlg;
  const check = cachedCheck(text, caseNumber);
  const usable = check.error ? cachedCheck(ollCase.videoAlg, caseNumber) : check;
  return {
    text,
    isCustom: custom !== undefined,
    check,
    usable,
    pattern: usable.pattern ?? defaultPattern(ollCase),
  };
}

export function currentAlgInfos(): CaseAlgInfo[] {
  return CASES.map((ollCase) => ({
    caseNumber: ollCase.number,
    moves: currentAlg(ollCase.number).usable.moves,
    known: store.caseData(ollCase.number).status !== 'unlearned',
  }));
}
