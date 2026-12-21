// The alg page: every case with its status, alg, orientation, stats and video.

import { CASES, GROUPS, casesInGroup, type OllCase } from '../data/cases.ts';
import { store, STATUSES, type Status } from '../state/store.ts';
import { currentAlg } from '../logic/current.ts';
import { checkAlg, dropLeadingRotation, rotateAlg } from '../logic/algs.ts';
import { algChoices, algSource, type AlgSource } from '../logic/sources.ts';
import { caseStats, slownessKey } from '../logic/stats.ts';
import { caseDiagram } from '../ui/diagram.ts';
import { formatTime, h, icon } from '../ui/dom.ts';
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
    root.replaceChildren(algsPage(render));
    window.scrollTo(0, scrollY);
  };
  render();
  return store.subscribe(render);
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

  const shown = (ollCase: OllCase) => pageState.statusFilter.has(store.caseData(ollCase.number).status);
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
      onclick: () => store.cycleStatus(ollCase.number),
    },
    caseDiagram(alg.pattern, 88),
  );

  const pill = sourcePill(algSource(ollCase, alg.text));
  // The pill follows the text in the edit box, and Cancel re-renders the card with the saved alg's
  // source.
  const editor = pageState.editing === ollCase.number
    ? algEditor(ollCase, render, (text) => setSourcePill(pill, algSource(ollCase, text)))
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

  const rotate = (turns: number) => () => store.setCustomAlg(ollCase.number, normalizedCustom(ollCase, rotateAlg(alg.usable.text, turns)));

  const statsLine = h('div', { class: 'stats-line' },
    h('span', {}, 'Best ', h('b', {}, formatTime(stats.best))),
    stats.averageOfTwelve !== undefined
      ? h('span', {}, 'ao12 ', h('b', {}, formatTime(stats.averageOfTwelve)))
      : h('span', { title: 'Mean of all solves. ao12 appears after 12 solves.' }, 'Mean ', h('b', {}, formatTime(stats.mean))),
    h('span', {}, `${stats.count} solves`),
  );

  return h(
    'article',
    { class: `case-card status-${data.status}`, id: `case-${ollCase.number}` },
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
      h('div', { class: 'rotate-buttons' },
        h('button', { class: 'icon-button', title: 'Turn the diagram counterclockwise', 'aria-label': 'Turn counterclockwise', onclick: rotate(-1) }, icon('replay')),
        h('button', { class: 'icon-button', title: 'Turn the diagram clockwise', 'aria-label': 'Turn clockwise', onclick: rotate(1) }, icon('replay', true)),
      ),
      h('button', {
        class: 'video-button',
        onclick: () => openVideoModal(ollCase, alg.text),
      }, `▶ ${formatVideoTime(ollCase.videoStart)}`),
    ),
    statsLine,
  );
}

// Stores an alg as custom only when its text differs from the video's alg. Text is compared rather
// than moves, so the same moves with different trigger parentheses are kept as the person wrote them.
function normalizedCustom(ollCase: OllCase, text: string): string | undefined {
  const normalize = (alg: string) => alg.replace(/[’‘′`´]/g, "'").replace(/\s+/g, ' ').trim();
  return normalize(text) === normalize(ollCase.videoAlg) ? undefined : text;
}

function sourcePill(source: AlgSource): HTMLElement {
  const pill = h('span', {});
  setSourcePill(pill, source);
  return pill;
}

function setSourcePill(pill: HTMLElement, source: AlgSource): void {
  pill.className = `source-pill source-${source.toLowerCase().replace(/\s+/g, '-')}`;
  pill.textContent = source;
}

// The editor sits beside the case's diagram, and the picker of known algs sits below them.
function algEditor(ollCase: OllCase, render: () => void, onTextChange: (text: string) => void): { editor: HTMLElement; picker: HTMLElement } {
  const alg = currentAlg(ollCase.number);
  const message = h('div', { class: 'editor-message error' });
  // A textarea wraps long algs onto more lines, so the whole alg stays visible while editing.
  const input = h('textarea', {
    class: 'alg-input',
    rows: '1',
    spellcheck: 'false',
    autocapitalize: 'off',
    autocomplete: 'off',
    'aria-label': `Alg for OLL ${ollCase.number}`,
  });
  input.value = alg.text;
  // Grows the box to fit every line of the alg. The height includes the borders (the page uses
  // border-box sizing) and scrollHeight does not, so the border width is added back.
  const fitHeight = () => {
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight + input.offsetHeight - input.clientHeight}px`;
  };
  const showCheck = () => {
    fitHeight();
    const check = checkAlg(input.value, ollCase.number);
    // The message only appears when the alg has a problem.
    message.textContent = check.error ? "This alg doesn't solve the case" : '';
    message.hidden = !check.error;
    onTextChange(input.value);
  };
  const save = () => {
    store.setCustomAlg(ollCase.number, normalizedCustom(ollCase, dropLeadingRotation(input.value.replace(/\s+/g, ' ').trim())));
    pageState.editing = undefined;
    render();
  };
  const cancel = () => {
    pageState.editing = undefined;
    render();
  };
  input.addEventListener('input', showCheck);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      // Enter saves instead of adding a line, since the lines only wrap a single alg.
      event.preventDefault();
      save();
    } else if (event.key === 'Escape') {
      cancel();
    }
  });
  queueMicrotask(() => {
    input.focus();
    input.select();
    showCheck();
  });
  const editor = h('div', { class: 'alg-editor' },
    input,
    message,
    h('div', { class: 'editor-buttons' },
      h('button', { class: 'primary', onclick: save }, 'Save'),
      h('button', { onclick: cancel }, 'Cancel'),
    ),
  );
  const picker = h('div', { class: 'alternates' },
    h('div', { class: 'muted' }, 'Pick an alg:'),
    algChoices(ollCase).map(({ text, source }) => {
      const pattern = checkAlg(text, ollCase.number).pattern;
      return h('button', {
        class: 'alternate',
        onclick: () => {
          input.value = text;
          showCheck();
          input.focus();
        },
      },
      pattern ? caseDiagram(pattern, 38) : null,
      h('span', { class: 'alternate-text' }, text),
      sourcePill(source));
    }),
  );
  return { editor, picker };
}
