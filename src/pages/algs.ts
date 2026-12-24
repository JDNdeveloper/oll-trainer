// The alg page: every case with its status, alg, orientation, stats and video.

import { CASES, GROUPS, PROBABILITY_TOTAL, casesInGroup, type OllCase } from '../data/cases.ts';
import { nextStatus, store, STATUSES, type Status } from '../state/store.ts';
import { currentAlg } from '../logic/current.ts';
import { algSource } from '../logic/sources.ts';
import { caseStats, slownessKey } from '../logic/stats.ts';
import { caseDiagram } from '../ui/diagram.ts';
import { formatSolveCount, formatTime, h, updateChildren } from '../ui/dom.ts';
import { algEditor, rotateButtons, setSourcePill, sourcePill } from '../ui/editor.ts';
import { formatVideoTime, openVideoModal } from '../ui/video.ts';

type SortOrder = 'group' | 'slowest' | 'number';

const STATUS_LABELS: Record<Status, string> = { unlearned: 'Unlearned', learning: 'Learning', finished: 'Finished' };

interface PageState {
  sort: SortOrder;
  // The case whose alg is being edited.
  editing?: number;
  // Only cases with one of these statuses are listed.
  statusFilter: Set<Status>;
  // Groups whose cases are hidden in the "By group" view.
  collapsedGroups: Set<string>;
}

// The sort, filter and collapsed groups stay in this browser across visits. They are kept apart from the
// store's data so they are not part of export, import or reset.
const VIEW_STORAGE_KEY = 'oll-trainer-algs-view';
const SORT_ORDERS: SortOrder[] = ['group', 'slowest', 'number'];

const pageState: PageState = loadViewState();

// How long a case stays listed after a status change filters it out.
const HIDE_DELAY_SECONDS = 5;

interface PendingHide {
  secondsLeft: number;
  timer: number;
}

// The countdowns for cases that a status change filtered out and that are still listed, by case number.
const pendingHides = new Map<number, PendingHide>();

// Changes a case's status. If the filters hide the new status, the case stays listed, highlighted, for a
// few seconds, so a misclick can be undone and the list does not jump right away.
function cycleStatus(number: number, render: () => void): void {
  cancelHide(number);
  const next = nextStatus(store.caseData(number).status);
  if (!pageState.statusFilter.has(next)) {
    scheduleHide(number, render);
  }
  // Storing the status re-renders the page, so the countdown has to be in place first.
  store.setStatus(number, next);
}

function scheduleHide(number: number, render: () => void): void {
  const pending: PendingHide = {
    secondsLeft: HIDE_DELAY_SECONDS,
    timer: window.setInterval(() => {
      pending.secondsLeft = Math.max(0, pending.secondsLeft - 1);
      // Rendering would discard the text typed into an open alg editor, so only the label changes until the
      // countdown is over and no editor is open.
      if (pending.secondsLeft === 0 && pageState.editing === undefined) {
        cancelHide(number);
        render();
        return;
      }
      document.querySelector(`#case-${number} .hiding-label`)?.replaceChildren(hidingText(pending));
    }, 1000),
  };
  pendingHides.set(number, pending);
}

function hidingText(pending: PendingHide): string {
  return pending.secondsLeft > 0 ? `Hiding in ${pending.secondsLeft}...` : 'Hiding after edit...';
}

// Stops a case's countdown. The case is then listed only if the filters show its status.
function cancelHide(number: number): void {
  window.clearInterval(pendingHides.get(number)?.timer);
  pendingHides.delete(number);
}

function cancelAllHides(): void {
  for (const number of [...pendingHides.keys()]) {
    cancelHide(number);
  }
}

// Reads the saved view, ignoring anything unknown so stale or edited values still load.
function loadViewState(): PageState {
  const state: PageState = { sort: 'group', statusFilter: new Set(STATUSES), collapsedGroups: new Set() };
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_STORAGE_KEY) ?? '{}');
    if (SORT_ORDERS.includes(saved.sort)) {
      state.sort = saved.sort;
    }
    if (Array.isArray(saved.statusFilter)) {
      state.statusFilter = new Set(STATUSES.filter((status) => saved.statusFilter.includes(status)));
    }
    if (Array.isArray(saved.collapsedGroups)) {
      state.collapsedGroups = new Set(GROUPS.filter((group) => saved.collapsedGroups.includes(group)));
    }
  } catch {
    // A corrupt value falls back to the defaults.
  }
  return state;
}

function saveViewState(): void {
  localStorage.setItem(VIEW_STORAGE_KEY, JSON.stringify({
    sort: pageState.sort,
    statusFilter: [...pageState.statusFilter],
    collapsedGroups: [...pageState.collapsedGroups],
  }));
}

export function renderAlgsPage(root: HTMLElement): () => void {
  // Every view change calls render, so saving here keeps the stored view current.
  const render = () => {
    saveViewState();
    const scrollY = window.scrollY;
    updateChildren(root, algsPage(render));
    window.scrollTo(0, scrollY);
  };
  render();
  const unsubscribe = store.subscribe(render);
  return () => {
    cancelAllHides();
    unsubscribe();
  };
}

function algsPage(render: () => void): HTMLElement {
  const counts = { unlearned: 0, learning: 0, finished: 0 };
  for (const ollCase of CASES) {
    counts[store.caseData(ollCase.number).status]++;
  }
  const sortButton = (order: SortOrder, label: string) =>
    h('button', {
      class: `segment ${pageState.sort === order ? 'active' : ''}`,
      onclick: () => {
        pageState.sort = order;
        render();
      },
    }, label);

  const filterButton = (status: Status) => {
    const active = pageState.statusFilter.has(status);
    return h('button', {
      class: `status-filter ${status} ${active ? 'active' : ''}`,
      'aria-pressed': active ? 'true' : 'false',
      title: active ? `Hide ${status} cases` : `Show ${status} cases`,
      onclick: () => {
        if (active) {
          pageState.statusFilter.delete(status);
        } else {
          pageState.statusFilter.add(status);
        }
        // Changing the filters applies them to every case right away.
        cancelAllHides();
        render();
      },
    }, `${counts[status]} ${status}`);
  };

  const header = h(
    'div',
    { class: 'page-header' },
    h('div', { class: 'status-summary' }, STATUSES.map(filterButton)),
    h('div', { class: 'segmented' }, sortButton('group', 'By group'), sortButton('slowest', 'Slowest'), sortButton('number', 'By number')),
    h('p', { class: 'hint' }, 'Click a diagram to cycle its status. Click an alg to edit it.'),
  );

  const shown = (ollCase: OllCase) =>
    pageState.statusFilter.has(store.caseData(ollCase.number).status) || pendingHides.has(ollCase.number);
  const sections: HTMLElement[] = [];
  if (pageState.sort === 'group') {
    for (const group of GROUPS) {
      const groupCases = casesInGroup(group);
      const cases = groupCases.filter(shown);
      if (cases.length === 0) {
        continue;
      }
      const collapsed = pageState.collapsedGroups.has(group);
      const toggle = () => {
        if (collapsed) {
          pageState.collapsedGroups.delete(group);
        } else {
          pageState.collapsedGroups.add(group);
        }
        render();
      };
      sections.push(
        h('section', { class: `group ${collapsed ? 'collapsed' : ''}` },
          h('h2', {},
            h('button', { class: 'group-toggle', 'aria-expanded': collapsed ? 'false' : 'true', onclick: toggle },
              h('span', { class: 'group-caret' }, collapsed ? '▸' : '▾'),
              group,
              h('span', { class: 'group-counts' }, STATUSES.filter((status) => groupStatusCount(groupCases, status) > 0).map((status) =>
                h('span', { class: `group-count ${status}`, title: `${groupStatusCount(groupCases, status)} ${status}` }, `${groupStatusCount(groupCases, status)}`))),
            ),
            h('a', { class: 'group-video', href: '#', onclick: (event: Event) => {
              event.preventDefault();
              openVideoModal(groupCases[0], group);
            } }, `▶ ${formatVideoTime(groupCases[0].videoStart)}`),
          ),
          collapsed ? null : h('div', { class: 'case-grid' }, cases.map((ollCase) => caseCard(ollCase, render))),
        ),
      );
    }
  } else {
    const cases = CASES.filter(shown);
    if (pageState.sort === 'number') {
      cases.sort((a, b) => a.number - b.number);
    } else {
      cases.sort((a, b) => slownessKey(caseStats(store.times(b.number))) - slownessKey(caseStats(store.times(a.number))));
    }
    if (cases.length > 0) {
      sections.push(h('section', { class: 'group' }, h('div', { class: 'case-grid' }, cases.map((ollCase) => caseCard(ollCase, render)))));
    }
  }
  if (sections.length === 0) {
    sections.push(h('div', { class: 'empty' }, 'No cases match the selected statuses.'));
  }
  return h('div', { class: 'algs-page' }, header, sections);
}

function groupStatusCount(cases: OllCase[], status: Status): number {
  return cases.filter((ollCase) => store.caseData(ollCase.number).status === status).length;
}

function caseCard(ollCase: OllCase, render: () => void): HTMLElement {
  const data = store.caseData(ollCase.number);
  const alg = currentAlg(ollCase.number);
  const stats = caseStats(store.times(ollCase.number));
  const diagramButton = h(
    'button',
    {
      class: 'diagram-button',
      title: `${STATUS_LABELS[data.status]}. Click to change.`,
      'aria-label': `OLL ${ollCase.number}, ${STATUS_LABELS[data.status]}. Click to change status.`,
      onclick: () => cycleStatus(ollCase.number, render),
    },
    caseDiagram(alg.pattern, 88),
  );

  const pill = sourcePill(algSource(ollCase, alg.text));
  // The pill and the diagram follow the text in the edit box, and Cancel re-renders the card with the
  // saved alg's source and diagram.
  const editor = pageState.editing === ollCase.number
    ? algEditor(ollCase, {
      onSave: (customAlg) => {
        pageState.editing = undefined;
        // Storing the alg notifies the page, which re-renders it.
        store.setCustomAlg(ollCase.number, customAlg);
      },
      onCancel: () => {
        pageState.editing = undefined;
        render();
      },
      onTextChange: (text, pattern) => {
        setSourcePill(pill, algSource(ollCase, text));
        diagramButton.replaceChildren(caseDiagram(pattern ?? alg.pattern, 88));
      },
    })
    : undefined;
  const algArea = editor ? editor.editor : h(
    'button',
    {
      class: `alg-text ${alg.check.error ? 'invalid' : ''}`,
      title: 'Click to edit',
      onclick: () => {
        pageState.editing = ollCase.number;
        render();
      },
    },
    alg.text,
  );

  const oneIn = PROBABILITY_TOTAL / ollCase.probability;
  const oddsPercent = (100 / oneIn).toFixed(1);
  const statsLine = h('div', { class: 'stats-line' },
    h('span', {}, 'Best ', h('b', {}, formatTime(stats.best))),
    stats.averageOfTwelve !== undefined
      ? h('span', {}, 'ao12 ', h('b', {}, formatTime(stats.averageOfTwelve)))
      : h('span', { title: 'Mean of all solves. ao12 appears after 12 solves.' }, 'Mean ', h('b', {}, formatTime(stats.mean))),
    h('span', {}, formatSolveCount(stats.count)),
    h('span', { class: 'case-odds', title: `Comes up in ${oddsPercent}% of solves` }, `1 in ${oneIn}`),
  );

  const pendingHide = pendingHides.get(ollCase.number);
  return h(
    'article',
    { class: `case-card status-${data.status} ${pendingHide ? 'hiding' : ''}`, id: `case-${ollCase.number}` },
    pendingHide ? h('span', { class: 'hiding-label' }, hidingText(pendingHide)) : null,
    h('div', { class: 'case-top' },
      diagramButton,
      h('div', { class: 'case-info' },
        h('div', { class: 'case-title' },
          h('span', { class: 'case-number' }, `OLL ${ollCase.number}`),
          h('span', { class: `status-chip ${data.status}` }, STATUS_LABELS[data.status]),
          pill,
        ),
        algArea,
        alg.check.error ? h('div', { class: 'error' }, alg.check.error) : null,
      ),
    ),
    // The alg picker spans the whole card rather than the column beside the diagram, so long algs
    // have room.
    editor?.picker,
    h('div', { class: 'case-actions' },
      rotateButtons(ollCase, (customAlg) => store.setCustomAlg(ollCase.number, customAlg)),
      h('button', {
        class: 'video-button',
        onclick: () => openVideoModal(ollCase, alg.text),
      }, `▶ ${formatVideoTime(ollCase.videoStart)}`),
    ),
    statsLine,
  );
}
