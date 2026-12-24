// The trainer page: shows a case and its setup, times the solve, and keeps a history of attempts.

import { CASES, GROUPS, casesInGroup, getCase } from '../data/cases.ts';
import { nextStatus, store, STATUSES, type SetupMode, type Status, type Weighting } from '../state/store.ts';
import { currentAlg, currentAlgInfos } from '../logic/current.ts';
import { makeSetup, prepareOllSetups, type CaseAlgInfo, type Setup, type SetupStep } from '../logic/setups.ts';
import { checkAlg } from '../logic/algs.ts';
import type { Pattern } from '../cube/oll.ts';
import { casesLeftInRound } from '../logic/rotation.ts';
import { algSource } from '../logic/sources.ts';
import { caseStats } from '../logic/stats.ts';
import { formatMoves } from '../cube/notation.ts';
import { caseDiagram } from '../ui/diagram.ts';
import { isTouchDevice, shortcutHint } from '../ui/device.ts';
import { formatSolveCount, formatTime, h, icon, phoneHiddenLabel, svgElement, unfocusedClick, updateChildren } from '../ui/dom.ts';
import { algEditor, rotateButtons, setSourcePill, type AlgEditor } from '../ui/editor.ts';
import { isVideoModalOpen, openVideoModal, replayVideo, videoEmbed } from '../ui/video.ts';

interface Attempt {
  caseNumber: number;
  setup: Setup;
  // The solve saved for this attempt. Saving again (after going back) replaces it.
  savedTime?: { id: string; milliseconds: number };
}

// A solve ends as 'stopped', where its time can be saved, or as 'failed', where it cannot.
type Phase = 'ready' | 'holding' | 'armed' | 'running' | 'stopped' | 'failed';

const HOLD_MILLISECONDS = 600;

// How long a solve's time stays up before the trainer goes to the next case by itself.
const ADVANCE_DELAY_MILLISECONDS = 1000;

const STATUS_LABELS: Record<Status, string> = { unlearned: 'Unlearned', learning: 'Learning', finished: 'Finished' };

// Kept at module level so the history survives switching pages.
const trainer = {
  history: [] as Attempt[],
  index: -1,
  phase: 'ready' as Phase,
  startedAt: 0,
  elapsed: 0,
  revealed: false,
  // The open editor for the current case's alg. It is kept between renders so typed text survives.
  editor: undefined as AlgEditor | undefined,
  // The case as the alg in the open editor solves it, or undefined when that alg does not solve the
  // case. It only applies while the editor is open.
  editorPattern: undefined as Pattern | undefined,
  holdTimer: undefined as number | undefined,
  // Set while a solve's saved time is shown briefly before the trainer goes to the next case by itself.
  advanceTimer: undefined as number | undefined,
  // Takes back the time that was just saved. It only applies while an advance is pending.
  undoSave: undefined as (() => void) | undefined,
  // The phase that a hold began from. It only applies while holding or armed.
  phaseBeforeHold: 'ready' as Phase,
  // True while the press that stopped the timer is still held, so its release does nothing.
  stopPressHeld: false,
  // The algs the attempts' setups were made from, as given by algsKey.
  algsKey: '',
  // Set when the history strip's arrows scrolled it away from the current attempt. It only applies
  // while anchorIndex is still the current attempt, so moving to another attempt brings it back.
  stripScroll: undefined as { start: number; anchorIndex: number } | undefined,
};

function algsKey(infos: CaseAlgInfo[]): string {
  return infos.map((info) => `${info.caseNumber}:${formatMoves(info.moves)}`).join('|');
}

// Remakes the setup of every attempt without a saved solve when a custom alg or orientation has
// changed since the setups were made, so setups always perform the person's current algs. Attempts
// with a saved solve keep the setup that was actually done, and so does the attempt given as keep.
function refreshStaleSetups(keep?: Attempt): void {
  const infos = currentAlgInfos();
  const key = algsKey(infos);
  if (key === trainer.algsKey) {
    return;
  }
  trainer.algsKey = key;
  for (const attempt of trainer.history) {
    if (!attempt.savedTime && attempt !== keep) {
      attempt.setup = makeSetup(store.settings.setupMode, attempt.caseNumber, infos);
    }
  }
}

export function selectedCases(): number[] {
  const selection = store.settings.selection;
  if (selection.mode === 'cases') {
    return CASES.map((ollCase) => ollCase.number).filter((number) => selection.cases.includes(number));
  }
  return CASES.map((ollCase) => ollCase.number).filter((number) => selection.statuses.includes(store.caseData(number).status));
}

function pickCase(pool: number[], avoid?: number): number {
  const eligible = store.settings.weighting === 'rotation'
    ? casesLeftInRound(pool, trainer.history.map((attempt) => attempt.caseNumber))
    : pool;
  const candidates = eligible.length > 1 ? eligible.filter((number) => number !== avoid) : eligible;
  const weight = (number: number) => (store.settings.weighting === 'realistic' ? getCase(number).probability : 1);
  const total = candidates.reduce((sum, number) => sum + weight(number), 0);
  let roll = Math.random() * total;
  for (const number of candidates) {
    roll -= weight(number);
    if (roll < 0) {
      return number;
    }
  }
  return candidates[candidates.length - 1];
}

function newAttempt(caseNumber: number): Attempt {
  refreshStaleSetups();
  return { caseNumber, setup: makeSetup(store.settings.setupMode, caseNumber, currentAlgInfos()) };
}

function currentAttempt(): Attempt | undefined {
  return trainer.history[trainer.index];
}

// True when Next has nothing new to show: the current attempt is the last one, and the only case
// in the pool is the current case, so a new attempt would look the same. While an advance is pending,
// Next skips the wait instead, which repeats the case as the advance itself would.
function nextWouldRepeat(): boolean {
  if (trainer.advanceTimer !== undefined) {
    return false;
  }
  const pool = selectedCases();
  return trainer.index === trainer.history.length - 1 && pool.length === 1 && pool[0] === currentAttempt()?.caseNumber;
}

// Phones and tablets always need a hold, since a single tap there is easy to make by accident.
function holdRequired(): boolean {
  return isTouchDevice() || store.settings.holdToStart;
}

function isHolding(): boolean {
  return trainer.phase === 'holding' || trainer.phase === 'armed';
}

// True from the end of a solve until the next one starts, including while a hold to start is in progress.
function solveEnded(): boolean {
  const phase = isHolding() ? trainer.phaseBeforeHold : trainer.phase;
  return phase === 'stopped' || phase === 'failed';
}

// Goes back to how things were before the hold, so letting go early keeps a time that can still be saved.
function cancelHold(): void {
  window.clearTimeout(trainer.holdTimer);
  if (isHolding()) {
    trainer.phase = trainer.phaseBeforeHold;
  }
}

function cancelAdvance(): void {
  window.clearTimeout(trainer.advanceTimer);
  trainer.advanceTimer = undefined;
  trainer.undoSave = undefined;
}

function resetSolve(): void {
  window.clearTimeout(trainer.holdTimer);
  cancelAdvance();
  trainer.phase = 'ready';
  trainer.elapsed = 0;
  trainer.revealed = false;
  trainer.editor = undefined;
  trainer.stopPressHeld = false;
}

export function renderTrainerPage(root: HTMLElement): () => void {
  let frame = 0;
  const layout = trainerLayout();
  root.replaceChildren(layout.page);
  const render = () => renderTrainer(layout, render);

  // Success always moves on, repeating the case when it is the only one in the pool. Next does
  // nothing in that situation instead, since the repeat would look like the same attempt.
  const goNext = (afterSuccess = false) => {
    if (!afterSuccess && nextWouldRepeat()) {
      return;
    }
    if (trainer.index < trainer.history.length - 1) {
      trainer.index++;
    } else {
      const pool = selectedCases();
      if (pool.length === 0) {
        render();
        return;
      }
      trainer.history.push(newAttempt(pickCase(pool, currentAttempt()?.caseNumber)));
      trainer.index = trainer.history.length - 1;
    }
    resetSolve();
    render();
  };
  const goTo = (index: number) => {
    if (trainer.phase === 'running' || index === trainer.index || !trainer.history[index]) {
      return;
    }
    trainer.index = index;
    resetSolve();
    render();
  };
  const goPrevious = () => {
    if (trainer.index > 0) {
      trainer.index--;
      resetSolve();
      render();
    }
  };
  const startTimer = () => {
    if (solveEnded()) {
      // Redoing a case hides its answer again. An answer revealed before the first solve stays.
      resetSolve();
    }
    trainer.phase = 'running';
    trainer.editor = undefined;
    trainer.startedAt = performance.now();
    render();
    const tick = () => {
      if (trainer.phase !== 'running') {
        return;
      }
      trainer.elapsed = performance.now() - trainer.startedAt;
      const display = root.querySelector('.timer-display');
      if (display) {
        display.textContent = formatTime(trainer.elapsed);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };
  const stopTimer = () => {
    trainer.elapsed = performance.now() - trainer.startedAt;
    trainer.phase = 'stopped';
    trainer.stopPressHeld = true;
    cancelAnimationFrame(frame);
    if (store.settings.advanceOnStop) {
      // Saving the time renders the page, so the pending advance must already be set by then.
      trainer.advanceTimer = window.setTimeout(() => {
        trainer.advanceTimer = undefined;
        goNext(true);
      }, ADVANCE_DELAY_MILLISECONDS);
      const attempt = currentAttempt();
      if (attempt) {
        // Saving can replace an earlier time for this attempt, so undoing brings that one back.
        const savedTime = attempt.savedTime;
        const times = store.times(attempt.caseNumber);
        trainer.undoSave = () => {
          attempt.savedTime = savedTime;
          store.setTimes(attempt.caseNumber, times);
        };
      }
      saveTime();
    }
    render();
  };
  // Ends the running solve as a failure, or turns a solve that was just stopped into one, taking back
  // its saved time, while the trainer waits to go to the next case. A failure never moves on by
  // itself, even when stopping the timer does, so the answer can be studied before the case is redone.
  const failSolve = () => {
    if (trainer.phase === 'running') {
      trainer.elapsed = performance.now() - trainer.startedAt;
      trainer.phase = 'failed';
      cancelAnimationFrame(frame);
    } else if (trainer.advanceTimer !== undefined) {
      const undoSave = trainer.undoSave;
      cancelAdvance();
      trainer.phase = 'failed';
      undoSave?.();
    } else {
      return;
    }
    render();
  };
  const pressStart = () => {
    if (!currentAttempt()) {
      return;
    }
    // A new press means the one that stopped the timer is over, even if its release was missed.
    trainer.stopPressHeld = false;
    // The next case is about to appear, so a press here must not redo the case that was just solved.
    if (trainer.advanceTimer !== undefined) {
      return;
    }
    if (trainer.phase === 'running') {
      stopTimer();
    } else if (!isHolding()) {
      if (holdRequired()) {
        trainer.phaseBeforeHold = trainer.phase;
        trainer.phase = 'holding';
        trainer.holdTimer = window.setTimeout(() => {
          if (trainer.phase === 'holding') {
            trainer.phase = 'armed';
            updateHeldTimer(root);
          }
        }, HOLD_MILLISECONDS);
        updateHeldTimer(root);
      } else {
        startTimer();
      }
    }
  };
  const pressEnd = () => {
    if (trainer.stopPressHeld) {
      trainer.stopPressHeld = false;
      return;
    }
    if (trainer.phase === 'armed') {
      startTimer();
    } else if (trainer.phase === 'holding') {
      cancelHold();
      updateHeldTimer(root);
    }
  };
  const saveTime = () => {
    const attempt = currentAttempt();
    if (!attempt) {
      return;
    }
    if (attempt.savedTime) {
      store.removeTime(attempt.caseNumber, attempt.savedTime.id);
    }
    const entry = store.addTime(attempt.caseNumber, Math.round(trainer.elapsed));
    attempt.savedTime = { id: entry.id, milliseconds: entry.milliseconds };
  };
  const markSuccess = () => {
    if (!currentAttempt() || trainer.phase !== 'stopped') {
      return;
    }
    // The time is already saved while an advance is pending, so this only skips the wait.
    if (trainer.advanceTimer === undefined) {
      saveTime();
    }
    goNext(true);
  };
  // Escape backs out of whatever is in progress: a running solve fails, a hold is canceled, and an
  // open alg editor closes. Only with none of these does it reset the timer, which never
  // deletes a saved time.
  const escape = () => {
    if (trainer.phase === 'running') {
      failSolve();
    } else if (isHolding()) {
      cancelHold();
      updateHeldTimer(root);
    } else if (trainer.editor) {
      trainer.editor = undefined;
      render();
    } else {
      resetSolve();
      render();
    }
  };
  const setStatus = (status: Status) => {
    const attempt = currentAttempt();
    if (!attempt || trainer.phase === 'running') {
      return;
    }
    statusChangedOnTrainer = true;
    try {
      store.setStatus(attempt.caseNumber, status);
    } finally {
      statusChangedOnTrainer = false;
    }
  };
  const cycleStatus = () => {
    const attempt = currentAttempt();
    if (attempt) {
      setStatus(nextStatus(store.caseData(attempt.caseNumber).status));
    }
  };
  const toggleReveal = () => {
    if (trainer.phase === 'running' || solveEnded()) {
      return;
    }
    trainer.revealed = !trainer.revealed;
    trainer.editor = undefined;
    render();
  };
  const setCustomAlg = (customAlg: string | undefined) => {
    const attempt = currentAttempt();
    if (!attempt || trainer.phase === 'running') {
      return;
    }
    algChangedOnTrainer = true;
    try {
      store.setCustomAlg(attempt.caseNumber, customAlg);
    } finally {
      algChangedOnTrainer = false;
    }
  };
  const editAlg = () => {
    const attempt = currentAttempt();
    if (!attempt || trainer.phase === 'running') {
      return;
    }
    // Going to the next case would close the editor.
    cancelAdvance();
    const ollCase = getCase(attempt.caseNumber);
    trainer.editorPattern = undefined;
    trainer.editor = algEditor(ollCase, {
      onSave: (customAlg) => {
        trainer.editor = undefined;
        setCustomAlg(customAlg);
      },
      onCancel: () => {
        trainer.editor = undefined;
        render();
      },
      onTextChange: (text, pattern) => {
        setSourcePill(layout.sourcePill, algSource(ollCase, text));
        trainer.editorPattern = pattern;
        render();
      },
    });
    render();
  };

  actions = { goNext, goPrevious, goTo, pressStart, pressEnd, failSolve, markSuccess, toggleReveal, setStatus, setCustomAlg, editAlg, render };

  const isTyping = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    return !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT'
      // Keys pressed on the alg editor's buttons activate those buttons instead of the shortcuts.
      || !!trainer.editor?.editor.contains(target) || !!trainer.editor?.picker.contains(target));
  };
  // Starts or restarts the answer's clip, but only while the answer's video is showing.
  const replayClip = () => {
    const attempt = currentAttempt();
    if (attempt && layout.video.dataset.caseNumber === String(attempt.caseNumber)) {
      replayVideo(layout.video, getCase(attempt.caseNumber));
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (isTyping(event) || isVideoModalOpen() || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    const handlers: Record<string, () => void> = {
      ' ': pressStart,
      Enter: markSuccess,
      Escape: escape,
      h: toggleReveal,
      H: toggleReveal,
      s: cycleStatus,
      S: cycleStatus,
      c: replayClip,
      C: replayClip,
      ArrowLeft: () => trainer.phase !== 'running' && goPrevious(),
      ArrowRight: () => {
        // Holding the key steps through the existing history but stops at its end, so a held key
        // does not create a run of new attempts.
        if (trainer.phase !== 'running' && (!event.repeat || trainer.index < trainer.history.length - 1)) {
          goNext();
        }
      },
    };
    // Held arrow keys repeat so the history can be scrolled quickly. Other keys act once per press.
    const repeats = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    const handler = handlers[event.key];
    if (handler) {
      event.preventDefault();
      if (!event.repeat || repeats) {
        handler();
      }
    }
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (event.key === ' ' && !isTyping(event) && !isVideoModalOpen()) {
      event.preventDefault();
      pressEnd();
    }
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  // Clicking the answer's video moves keyboard focus into YouTube's iframe, where Space would control
  // the video and never reach the timer. The click itself still reaches the video.
  const onWindowBlur = () => {
    window.setTimeout(() => {
      const focused = document.activeElement;
      if (focused instanceof HTMLIFrameElement && layout.video.contains(focused)) {
        focused.blur();
        window.focus();
      }
    }, 0);
  };
  window.addEventListener('blur', onWindowBlur);

  // Drops attempts that have no saved solve and whose case left the practice pool, from the
  // current attempt onward. Earlier attempts stay so going back still works. If the current
  // attempt is dropped, a new one from the pool takes its place.
  const syncWithPool = () => {
    const pool = new Set(selectedCases());
    const kept = trainer.history.filter((attempt, index) =>
      index < trainer.index || attempt.savedTime || pool.has(attempt.caseNumber),
    );
    const currentKept = currentAttempt() && kept.includes(currentAttempt()!);
    if (!currentKept) {
      // Attempts before the current one are always kept. Pointing just past them makes goNext
      // add a new attempt, or show the empty message when the pool is empty.
      trainer.history = trainer.history.slice(0, Math.max(trainer.index, 0));
      trainer.index = trainer.history.length;
      resetSolve();
      goNext();
      return;
    }
    trainer.index = kept.indexOf(currentAttempt()!);
    trainer.history = kept;
    render();
  };
  let poolKey = selectedCases().join(',');
  // Algs may have been edited on the Algs page while this page was closed.
  refreshStaleSetups();
  syncWithPool();
  // Switching to OLL alg setups is instant once this table is built.
  const warmUp = window.setTimeout(() => prepareOllSetups(currentAlgInfos()), 300);

  const unsubscribe = store.subscribe(() => {
    if (trainer.phase === 'running') {
      return;
    }
    // The person may already have done the current setup on their cube. It still creates the case
    // after an alg or orientation change made on this page, so it stays as it is.
    refreshStaleSetups(algChangedOnTrainer ? currentAttempt() : undefined);
    const newPoolKey = selectedCases().join(',');
    // A status changed on this page only affects which cases come up next. The attempts already
    // in the history, including the current one, stay even if their cases left the pool.
    if (newPoolKey !== poolKey && !statusChangedOnTrainer) {
      poolKey = newPoolKey;
      syncWithPool();
    } else {
      poolKey = newPoolKey;
      render();
    }
  });
  return () => {
    unsubscribe();
    window.clearTimeout(warmUp);
    cancelAnimationFrame(frame);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onWindowBlur);
    trainer.editor = undefined;
    cancelHold();
    if (trainer.advanceTimer !== undefined) {
      cancelAdvance();
      goNext(true);
    }
    if (!solveEnded()) {
      resetSolve();
    }
  };
}

let actions: {
  goNext: () => void;
  goPrevious: () => void;
  goTo: (index: number) => void;
  pressStart: () => void;
  pressEnd: () => void;
  failSolve: () => void;
  markSuccess: () => void;
  toggleReveal: () => void;
  setStatus: (status: Status) => void;
  setCustomAlg: (customAlg: string | undefined) => void;
  editAlg: () => void;
  render: () => void;
};

// True while the trainer itself changes the current case's status, so the store listener in
// renderTrainerPage keeps the history as it is.
let statusChangedOnTrainer = false;

// True while the trainer itself changes the current case's alg or orientation, so the store listener
// in renderTrainerPage keeps the current attempt's setup.
let algChangedOnTrainer = false;

// Runs a button's action without giving the button focus, so Space keeps controlling the timer.
function button(label: string | (Node | string)[], onClick: () => void, attributes: Record<string, string | boolean> = {}): HTMLButtonElement {
  return h('button', { ...attributes, ...unfocusedClick(onClick) }, label);
}

// The trainer's elements that persist between renders. The video's iframe is only replaced when
// its case changes, since rebuilding it reloads the video and makes it flash.
interface TrainerLayout {
  page: HTMLElement;
  controls: HTMLElement;
  content: HTMLElement;
  attempt: HTMLElement;
  main: HTMLElement;
  hiddenAnswer: HTMLElement;
  answer: HTMLElement;
  answerInfo: HTMLElement;
  // The source of the answer's alg. It follows the text in the alg editor while that is open.
  sourcePill: HTMLElement;
  video: HTMLElement;
  answerButtons: HTMLElement;
}

function trainerLayout(): TrainerLayout {
  const main = h('div', { class: 'attempt-main' });
  const hiddenAnswer = h('div', { class: 'answer hidden-answer' });
  const answerInfo = h('div', { class: 'answer-info' });
  const sourcePill = h('span');
  const video = h('div', { class: 'video-slot' });
  video.addEventListener('clipplaying', () => {
    // The stylesheet switches the clip button's label from this attribute, without a render.
    video.dataset.hasPlayed = 'true';
  });
  const answerButtons = h('div', { class: 'inline-buttons' });
  const answer = h('div', { class: 'answer' }, answerInfo, video, answerButtons);
  const attempt = h('div', { class: 'attempt' }, main, h('aside', { class: 'attempt-side' }, hiddenAnswer, answer));
  const controls = h('div');
  const content = h('div');
  return { page: h('div', { class: 'trainer-page' }, controls, content), controls, content, attempt, main, hiddenAnswer, answer, answerInfo, sourcePill, video, answerButtons };
}

function renderTrainer(layout: TrainerLayout, render: () => void): void {
  const attempt = currentAttempt();
  updateChildren(layout.controls, controlsBar(render, selectedCases().length));
  if (!attempt) {
    layout.video.replaceChildren();
    delete layout.video.dataset.caseNumber;
    layout.content.replaceChildren(h('div', { class: 'empty' }, 'No cases are selected. Open "Cases to practice" above, or mark cases as learning on the Algs page.'));
    return;
  }
  if (layout.attempt.parentElement !== layout.content) {
    layout.content.replaceChildren(layout.attempt);
  }
  updateChildren(layout.main, ...mainView(attempt));

  // The answer stays hidden during a pending advance, since its video would load only to be removed.
  const showAnswer = trainer.revealed || (solveEnded() && trainer.advanceTimer === undefined);
  layout.hiddenAnswer.hidden = showAnswer;
  layout.answer.hidden = !showAnswer;
  const videoKey = showAnswer ? String(attempt.caseNumber) : '';
  if ((layout.video.dataset.caseNumber ?? '') !== videoKey) {
    layout.video.replaceChildren(...(showAnswer ? [videoEmbed(getCase(attempt.caseNumber))] : []));
    layout.video.dataset.caseNumber = videoKey;
    delete layout.video.dataset.hasPlayed;
  }
  if (showAnswer) {
    const alg = currentAlg(attempt.caseNumber);
    // Moving the open editor in the page would take focus out of its text box, so it stays in place.
    if (!trainer.editor || !layout.answerInfo.contains(trainer.editor.editor)) {
      setSourcePill(layout.sourcePill, algSource(getCase(attempt.caseNumber), alg.text));
      layout.answerInfo.replaceChildren(...answerInfo(attempt, layout.sourcePill));
    }
    layout.answerButtons.replaceChildren(
      button([icon('open_in_full'), phoneHiddenLabel('Larger video')], () => openVideoModal(getCase(attempt.caseNumber), alg.text), { class: 'larger-video-button' }),
      button([
        h('span', { class: 'clip-label start' }, icon('play_arrow'), phoneHiddenLabel(`Start clip${shortcutHint('c')}`)),
        h('span', { class: 'clip-label replay' }, icon('replay'), phoneHiddenLabel(`Replay clip${shortcutHint('c')}`)),
      ], () => replayVideo(layout.video, getCase(attempt.caseNumber)), { class: 'clip-button' }),
      ...(trainer.revealed && !solveEnded() ? [button(`Hide${shortcutHint('h')}`, actions.toggleReveal)] : []),
    );
  } else {
    layout.hiddenAnswer.replaceChildren(
      h('p', {}, 'The alg and video appear after the solve.'),
      button(`Reveal now${shortcutHint('h')}`, actions.toggleReveal),
    );
  }
}

function segmented<T extends string>(options: [value: T, label: string, title?: string][], current: T, onChange: (value: T) => void, disabled = false): HTMLElement {
  return h('div', { class: 'segmented' }, options.map(([value, label, title = false]) =>
    button(label, () => onChange(value), { class: `segment ${value} ${current === value ? 'active' : ''}`, disabled, title }),
  ));
}

function controlsBar(render: () => void, poolSize: number): HTMLElement {
  const settings = store.settings;
  const setMode = (setupMode: SetupMode) => {
    store.updateSettings({ setupMode });
    // Attempts without a saved solve switch to the new mode, keeping their cases.
    trainer.history = trainer.history.map((attempt, index) =>
      attempt.savedTime || (index === trainer.index && trainer.phase === 'running') ? attempt : newAttempt(attempt.caseNumber),
    );
    render();
  };
  return h('div', { class: 'controls' },
    selectionPanel(poolSize),
    h('div', { class: 'control-row' },
      h('div', { class: 'control' },
        h('span', { class: 'control-label' }, 'Setup'),
        segmented<SetupMode>([['shortest', 'Shortest'], ['oll', 'OLL alg']], settings.setupMode, setMode),
      ),
      h('div', { class: 'control' },
        h('span', { class: 'control-label' }, 'Weighting'),
        segmented<Weighting>([
          ['rotation', 'Rotation', 'Every selected case comes up once, in random order, before any repeats'],
          ['equal', 'Equal', 'Every selected case is equally likely'],
          ['realistic', 'Realistic', 'Cases come up as often as in real solves'],
        ], settings.weighting, (weighting) => store.updateSettings({ weighting })),
      ),
    ),
  );
}

// Reads a checkbox that was just changed and takes focus off it, so Space goes back to controlling the timer.
function takeChecked(event: Event): boolean {
  const checkbox = event.currentTarget as HTMLInputElement;
  checkbox.blur();
  return checkbox.checked;
}

let selectionOpen = false;

function selectionPanel(poolSize: number): HTMLElement {
  const selection = store.settings.selection;
  const details = h('details', {
    class: 'selection',
    open: selectionOpen,
    ontoggle: (event: Event) => {
      selectionOpen = (event.currentTarget as HTMLDetailsElement).open;
    },
  });
  const summary = h('summary', {}, `Cases to practice: ${poolSize} selected`);
  const statusCounts = (status: Status) => CASES.filter((ollCase) => store.caseData(ollCase.number).status === status).length;

  const statusOptions = h('div', { class: 'status-options' }, STATUSES.map((status) => {
    const checkbox = h('input', {
      type: 'checkbox',
      checked: selection.statuses.includes(status),
      onchange: (event: Event) => {
        const checked = takeChecked(event);
        const statuses = checked ? [...selection.statuses, status] : selection.statuses.filter((entry) => entry !== status);
        store.updateSelection({ statuses });
      },
    });
    return h('label', { class: `status-option ${status}` }, checkbox, `${STATUS_LABELS[status]} (${statusCounts(status)})`);
  }));

  const toggleCases = (numbers: number[], on: boolean) => {
    const set = new Set(selection.cases);
    for (const number of numbers) {
      if (on) {
        set.add(number);
      } else {
        set.delete(number);
      }
    }
    store.updateSelection({ cases: [...set] });
  };
  const caseOptions = h('div', { class: 'case-options' },
    h('div', { class: 'inline-buttons' },
      button('Select all', () => toggleCases(CASES.map((ollCase) => ollCase.number), true)),
      button('Select none', () => toggleCases(CASES.map((ollCase) => ollCase.number), false)),
      STATUSES.map((status) => button(`+ ${STATUS_LABELS[status].toLowerCase()}`, () =>
        toggleCases(CASES.filter((ollCase) => store.caseData(ollCase.number).status === status).map((ollCase) => ollCase.number), true))),
    ),
    GROUPS.map((group) => {
      const numbers = casesInGroup(group).map((ollCase) => ollCase.number);
      const chosen = numbers.filter((number) => selection.cases.includes(number));
      const groupBox = h('input', {
        type: 'checkbox',
        checked: chosen.length === numbers.length,
        onchange: (event: Event) => toggleCases(numbers, takeChecked(event)),
      });
      groupBox.indeterminate = chosen.length > 0 && chosen.length < numbers.length;
      return h('div', { class: 'group-option' },
        h('label', { class: 'group-label' }, groupBox, group),
        h('div', { class: 'case-toggles' }, numbers.map((number) => {
          const on = selection.cases.includes(number);
          return h('button', {
            class: `case-toggle status-${store.caseData(number).status} ${on ? 'on' : ''}`,
            title: `OLL ${number}`,
            'aria-pressed': on ? 'true' : 'false',
            ...unfocusedClick(() => toggleCases([number], !on)),
          }, caseDiagram(currentAlg(number).pattern, 44), h('span', {}, number));
        })),
      );
    }),
  );

  details.append(
    summary,
    h('div', { class: 'selection-body' },
      segmented<'status' | 'cases'>([['status', 'By status'], ['cases', 'Pick cases']], selection.mode, (mode) => store.updateSelection({ mode })),
      selection.mode === 'status' ? statusOptions : caseOptions,
    ),
  );
  return details;
}

// The alg text and diagram for a setup step, taken from the moves the step performs. The person's
// current alg is shown as they typed it when it matches. An older saved attempt whose alg has
// since changed shows the moves it was made with.
function stepAlg(step: SetupStep): { text: string; pattern: Pattern } {
  const alg = currentAlg(step.caseNumber);
  if (formatMoves(alg.usable.moves) === formatMoves(step.moves)) {
    return { text: alg.usable.text, pattern: alg.pattern };
  }
  const text = formatMoves(step.moves);
  return { text, pattern: checkAlg(text, step.caseNumber).pattern ?? alg.pattern };
}

function setupView(setup: Setup): HTMLElement {
  if (setup.kind === 'shortest') {
    return h('div', { class: 'setup' }, h('div', { class: 'setup-label' }, 'Setup from a solved top'), h('div', { class: 'setup-moves' }, formatMoves(setup.moves)));
  }
  if (setup.kind === 'fallback') {
    return h('div', { class: 'setup' },
      h('div', { class: 'setup-label' }, 'Setup from a solved top'),
      h('div', { class: 'setup-moves' }, formatMoves(setup.moves)),
      h('div', { class: 'muted' }, 'No OLL alg (or pair of algs) creates this case, so this is the shortest setup.'),
    );
  }
  return h('div', { class: 'setup' },
    h('div', { class: 'setup-label' }, setup.steps.length === 1 ? 'From a solved top, do this OLL alg' : 'From a solved top, do these two OLL algs'),
    h('div', { class: 'setup-steps' }, setup.steps.map((step, index) => {
      const alg = stepAlg(step);
      return h('div', { class: 'setup-step' },
        caseDiagram(alg.pattern, 56),
        h('div', {},
          h('div', { class: 'setup-step-label' }, setup.steps.length > 1 ? `${index + 1}. OLL ${step.caseNumber}` : `OLL ${step.caseNumber}`),
          h('div', { class: 'setup-moves' }, alg.text),
        ),
      );
    })),
  );
}

function timerClass(): string {
  return `timer phase-${trainer.phase} ${isTouchDevice() ? 'tappable' : ''}`;
}

function timerHint(): string {
  if (trainer.advanceTimer !== undefined) {
    return 'Time saved';
  }
  const tappable = isTouchDevice();
  const holdHint = tappable ? 'Hold and release to start' : 'Hold Space for 0.6 seconds, then release to start';
  const startHint = holdRequired() ? holdHint : 'Press Space to start';
  return {
    ready: startHint,
    holding: 'Keep holding…',
    armed: 'Release to start',
    running: tappable ? 'Tap to stop, or ✕ Fail below' : 'Press Space to stop or Escape to fail',
    stopped: `${startHint}. ${tappable ? '✓ Success' : 'Enter'} saves the time.`,
    failed: startHint,
  }[trainer.phase];
}

// Shows a hold's progress by changing the existing timer. A full render would replace the element
// under the finger, and the browser could then lose the release that starts the timer.
function updateHeldTimer(root: HTMLElement): void {
  const area = root.querySelector('.timer');
  const display = root.querySelector('.timer-display');
  const hint = root.querySelector('.timer-hint');
  if (area && display && hint) {
    area.className = timerClass();
    display.textContent = formatTime(shownTime());
    hint.textContent = timerHint();
  }
}

// The last solve's time stays up until a hold is long enough to start the next solve.
function shownTime(): number {
  return trainer.phase === 'armed' ? 0 : trainer.elapsed;
}

function timerView(): HTMLElement {
  // The timer is tapped on phones and tablets. Elsewhere only Space controls it, so a stray click
  // cannot start or stop a solve.
  const tappable = isTouchDevice();
  const handlers = {
    onpointerdown: (event: Event) => {
      event.preventDefault();
      actions.pressStart();
    },
    onpointerup: (event: Event) => {
      event.preventDefault();
      actions.pressEnd();
    },
    onpointercancel: () => actions.pressEnd(),
  };
  return h('div', { class: timerClass(), role: tappable ? 'button' : 'group', 'aria-label': 'Timer', ...(tappable ? handlers : {}) },
    h('div', { class: 'timer-display' }, formatTime(shownTime())),
    h('div', { class: 'timer-hint' }, timerHint()),
  );
}

// The answer's alg, which opens the editor when clicked, or the editor while it is open.
function answerAlg(text: string, invalid: boolean): HTMLElement[] {
  if (trainer.editor) {
    return [trainer.editor.editor, trainer.editor.picker];
  }
  const className = `alg-text answer-alg ${invalid ? 'invalid' : ''}`;
  // A revealed alg can be read during the solve, so it is plain text then rather than a dimmed,
  // disabled button.
  return trainer.phase === 'running'
    ? [h('div', { class: className }, text)]
    : [button(text, actions.editAlg, { class: className, title: 'Click to edit' })];
}

function answerInfo(attempt: Attempt, sourcePill: HTMLElement): HTMLElement[] {
  const alg = currentAlg(attempt.caseNumber);
  const stats = caseStats(store.times(attempt.caseNumber));
  return [
    h('div', { class: 'answer-title' },
      h('span', {}, `OLL ${attempt.caseNumber}`, h('span', { class: 'muted' }, ` · ${getCase(attempt.caseNumber).group}`)),
      sourcePill,
    ),
    ...answerAlg(alg.text, alg.check.error !== undefined),
    ...(alg.check.error && !trainer.editor ? [h('div', { class: 'error' }, `${alg.check.error}. Setups use the video's alg.`)] : []),
    h('div', { class: 'stats-line' },
      h('span', {}, 'Best ', h('b', {}, formatTime(stats.best))),
      stats.averageOfTwelve !== undefined
        ? h('span', {}, 'ao12 ', h('b', {}, formatTime(stats.averageOfTwelve)))
        : h('span', {}, 'Mean ', h('b', {}, formatTime(stats.mean))),
      h('span', {}, formatSolveCount(stats.count)),
    ),
  ];
}

const HISTORY_STRIP_LENGTH = 5;

// A chevron icon drawn with SVG, so it sits exactly in the middle of its button. Text arrows sit
// off center because of the font's baseline and side bearings.
function chevron(points: string): SVGElement {
  const icon = svgElement('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
  icon.append(svgElement('polyline', { points }));
  return icon;
}

// The last few attempts as small diagrams with their saved times. The current attempt is
// highlighted, and clicking another one goes back to it.
function historyStrip(): HTMLElement {
  const length = trainer.history.length;
  const lastStart = Math.max(0, length - HISTORY_STRIP_LENGTH);
  const followingStart = Math.max(0, Math.min(lastStart, trainer.index));
  const scroll = trainer.stripScroll?.anchorIndex === trainer.index ? trainer.stripScroll : undefined;
  const start = scroll ? Math.max(0, Math.min(lastStart, scroll.start)) : followingStart;
  const entries = trainer.history.slice(start, start + HISTORY_STRIP_LENGTH);
  const scrollBy = (amount: number) => () => {
    trainer.stripScroll = { start: Math.max(0, Math.min(lastStart, start + amount)), anchorIndex: trainer.index };
    actions.render();
  };
  const chips = entries.map((attempt, offset) => {
    const index = start + offset;
    const current = index === trainer.index;
    const time = attempt.savedTime ? formatTime(attempt.savedTime.milliseconds) : '-';
    return h('button', {
      class: `history-chip ${current ? 'current' : ''} ${attempt.savedTime ? 'saved' : ''}`,
      title: current ? 'Current attempt' : `Go back to this attempt (${time})`,
      'aria-current': current ? 'true' : null,
      disabled: trainer.phase === 'running' && !current,
      ...unfocusedClick(() => actions.goTo(index)),
    }, caseDiagram(currentAlg(attempt.caseNumber).pattern, 36), h('span', {}, time));
  });
  return h('div', { class: 'history-strip', 'aria-label': 'Recent attempts' },
    h('button', {
      class: 'history-scroll',
      title: 'Show earlier attempts',
      'aria-label': 'Show earlier attempts',
      disabled: start <= 0,
      ...unfocusedClick(scrollBy(-HISTORY_STRIP_LENGTH)),
    }, chevron('15 6 9 12 15 18')),
    chips,
    h('button', {
      class: 'history-scroll',
      title: 'Show later attempts',
      'aria-label': 'Show later attempts',
      disabled: start >= lastStart,
      ...unfocusedClick(scrollBy(HISTORY_STRIP_LENGTH)),
    }, chevron('9 6 15 12 9 18')),
  );
}

function mainView(attempt: Attempt): HTMLElement[] {
  const alg = currentAlg(attempt.caseNumber);
  // The diagram previews the orientation of the alg in the open editor.
  const pattern = (trainer.editor && trainer.editorPattern) ?? alg.pattern;
  // Fail takes Success's place while a solve can be failed. The columns have a fixed share of the
  // width, so swapping the labels moves nothing.
  const running = trainer.phase === 'running';
  const outcome = running || trainer.advanceTimer !== undefined
    ? button('✕ Fail', actions.failSolve, { class: 'danger', title: running ? `End the solve as a failure${shortcutHint('Escape')}` : 'Remove the saved time and stay on this case' })
    : button('✓ Success', actions.markSuccess, { class: 'primary', disabled: trainer.phase !== 'stopped', title: `Save the time and go on${shortcutHint('Enter')}` });
  const navigation = h('div', { class: 'trainer-buttons' },
    button('◀ Prev', actions.goPrevious, { disabled: trainer.index <= 0 || trainer.phase === 'running', title: `Previous attempt${shortcutHint('Left arrow')}` }),
    outcome,
    button('Next ▶', () => actions.goNext(), {
      disabled: trainer.phase === 'running' || nextWouldRepeat(),
      title: nextWouldRepeat() ? 'This is the only case selected' : `Next attempt${shortcutHint('Right arrow')}`,
    }),
  );
  const status = h('div', { class: 'trainer-status', title: `This case's status${shortcutHint('s cycles it')}` },
    h('span', { class: 'control-label' }, 'Status'),
    segmented<Status>(STATUSES.map((value) => [value, STATUS_LABELS[value]]), store.caseData(attempt.caseNumber).status, actions.setStatus, trainer.phase === 'running'),
  );
  return [
    historyStrip(),
    h('div', { class: 'target' }, caseDiagram(pattern, 168)),
    // Turning the diagram rewrites the alg, which would leave an open editor showing the old one.
    rotateButtons(getCase(attempt.caseNumber), actions.setCustomAlg, trainer.phase === 'running' || trainer.editor !== undefined),
    setupView(attempt.setup),
    timerView(),
    navigation,
    status,
    ...(isTouchDevice() ? [] : [h('div', { class: 'shortcut-hint muted' }, 'Space: timer · Enter: success · Esc: fail · h: reveal · s: status · ←/→: previous/next')]),
  ];
}
