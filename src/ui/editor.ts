// The controls that customize a case's alg and orientation, shared by the Algs and Train pages.

import type { OllCase } from '../data/cases.ts';
import type { Pattern } from '../cube/oll.ts';
import { currentAlg } from '../logic/current.ts';
import { checkAlg, dropLeadingRotation, rotateAlg } from '../logic/algs.ts';
import { algChoices, type AlgSource } from '../logic/sources.ts';
import { caseDiagram } from './diagram.ts';
import { h, icon } from './dom.ts';

// Stores an alg as custom only when its text differs from the video's alg. Text is compared rather
// than moves, so the same moves with different trigger parentheses are kept as the person wrote them.
export function normalizedCustom(ollCase: OllCase, text: string): string | undefined {
  const normalize = (alg: string) => alg.replace(/[’‘′`´]/g, "'").replace(/\s+/g, ' ').trim();
  return normalize(text) === normalize(ollCase.videoAlg) ? undefined : text;
}

export function sourcePill(source: AlgSource): HTMLElement {
  const pill = h('span', {});
  setSourcePill(pill, source);
  return pill;
}

export function setSourcePill(pill: HTMLElement, source: AlgSource): void {
  pill.className = `source-pill source-${source.toLowerCase().replace(/\s+/g, '-')}`;
  pill.textContent = source;
}

// The two buttons that turn a case's diagram. onTurn receives the custom alg to store.
export function rotateButtons(ollCase: OllCase, onTurn: (customAlg: string | undefined) => void, disabled = false): HTMLElement {
  const rotate = (turns: number) => (event: Event) => {
    // Taking focus off the button keeps Space free for a page's own shortcuts.
    (event.currentTarget as HTMLElement).blur();
    onTurn(normalizedCustom(ollCase, rotateAlg(currentAlg(ollCase.number).usable.text, turns)));
  };
  return h('div', { class: 'rotate-buttons' },
    h('button', { class: 'icon-button', title: 'Turn the diagram counterclockwise', 'aria-label': 'Turn counterclockwise', disabled, onclick: rotate(-1) }, icon('replay')),
    h('button', { class: 'icon-button', title: 'Turn the diagram clockwise', 'aria-label': 'Turn clockwise', disabled, onclick: rotate(1) }, icon('replay', true)),
  );
}

export interface AlgEditor {
  editor: HTMLElement;
  // The list of known algs to pick from. It is separate so a page can give it more room.
  picker: HTMLElement;
}

interface AlgEditorHandlers {
  // Receives the custom alg to store, or undefined for the video's alg.
  onSave: (customAlg: string | undefined) => void;
  onCancel: () => void;
  // Receives the text and the case's diagram as it would be if the text were saved. The diagram is
  // undefined when the alg does not solve the case.
  onTextChange: (text: string, pattern: Pattern | undefined) => void;
}

export function algEditor(ollCase: OllCase, { onSave, onCancel, onTextChange }: AlgEditorHandlers): AlgEditor {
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
    // Saving drops a leading rotation, so the diagram is of the alg without it.
    const saved = checkAlg(dropLeadingRotation(input.value), ollCase.number);
    onTextChange(input.value, saved.error ? undefined : saved.pattern ?? undefined);
  };
  const save = () => onSave(normalizedCustom(ollCase, dropLeadingRotation(input.value.replace(/\s+/g, ' ').trim())));
  input.addEventListener('input', showCheck);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      // Enter saves instead of adding a line, since the lines only wrap a single alg.
      event.preventDefault();
      save();
    } else if (event.key === 'Escape') {
      onCancel();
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
      h('button', { onclick: onCancel }, 'Cancel'),
    ),
  );
  const picker = h('div', { class: 'alternates' },
    h('div', { class: 'muted' }, 'Pick an alg:'),
    algChoices(ollCase).map(({ text, source }) => {
      const pattern = checkAlg(text, ollCase.number).pattern;
      return h('button', {
        class: 'alternate',
        // Pressing a button normally takes focus from the text box until the click gives it back, which
        // makes the box's focus outline flash. Preventing that keeps focus in the box throughout.
        onmousedown: (event: Event) => event.preventDefault(),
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
