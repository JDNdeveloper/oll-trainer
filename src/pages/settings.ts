// The settings page: timer and trainer settings, and export, import and reset of saved data.

import { store, partsInExport, DATA_PARTS, DATA_PART_LABELS, type DataPart, type SetupMode, type Weighting } from '../state/store.ts';
import { isTouchDevice } from '../ui/device.ts';
import { h } from '../ui/dom.ts';

interface PendingImport {
  fileName: string;
  text: string;
  parts: DataPart[];
}

let pendingImport: PendingImport | undefined;
let importMessage = '';

export function renderSettingsPage(root: HTMLElement): () => void {
  const render = () => root.replaceChildren(settingsPage(render));
  render();
  return store.subscribe(render);
}

function partCheckboxes(available: DataPart[], name: string): { element: HTMLElement; chosen: () => DataPart[] } {
  const boxes = new Map<DataPart, HTMLInputElement>();
  const element = h('div', { class: 'part-options' }, available.map((part) => {
    const box = h('input', { type: 'checkbox', checked: true, name });
    boxes.set(part, box);
    return h('label', {}, box, DATA_PART_LABELS[part]);
  }));
  return { element, chosen: () => available.filter((part) => boxes.get(part)!.checked) };
}

function radioGroup<T extends string>(name: string, options: [T, string][], current: T, onChange: (value: T) => void): HTMLElement {
  return h('div', { class: 'radio-group' }, options.map(([value, label]) => {
    const input = h('input', { type: 'radio', name, value, checked: current === value });
    input.addEventListener('change', () => onChange(value));
    return h('label', {}, input, label);
  }));
}

function download(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = h('a', { href: url, download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function settingsPage(render: () => void): HTMLElement {
  const settings = store.settings;

  const holdBox = h('input', { type: 'checkbox', checked: settings.holdToStart });
  holdBox.addEventListener('change', () => store.updateSettings({ holdToStart: holdBox.checked }));
  const advanceBox = h('input', { type: 'checkbox', checked: settings.advanceOnStop });
  advanceBox.addEventListener('change', () => store.updateSettings({ advanceOnStop: advanceBox.checked }));

  const exportParts = partCheckboxes(DATA_PARTS, 'export');
  const exportSection = h('section', { class: 'settings-section' },
    h('h2', {}, 'Export'),
    h('p', { class: 'muted' }, 'Saves the chosen data to a JSON file.'),
    exportParts.element,
    h('button', {
      class: 'primary',
      onclick: () => {
        const parts = exportParts.chosen();
        if (parts.length === 0) {
          return;
        }
        const date = new Date().toISOString().slice(0, 10);
        download(`oll-trainer-${date}.json`, store.exportData(parts));
      },
    }, 'Export'),
  );

  const fileInput = h('input', { type: 'file', accept: 'application/json,.json' });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) {
      return;
    }
    const text = await file.text();
    try {
      pendingImport = { fileName: file.name, text, parts: partsInExport(text) };
      importMessage = '';
    } catch (error) {
      pendingImport = undefined;
      importMessage = error instanceof Error ? error.message : 'The file could not be read.';
    }
    render();
  });
  const importBody: HTMLElement[] = [];
  if (pendingImport) {
    const importParts = partCheckboxes(pendingImport.parts, 'import');
    const pending = pendingImport;
    importBody.push(
      h('p', {}, `${pending.fileName} contains:`),
      importParts.element,
      h('p', { class: 'muted' }, 'Each chosen part replaces what is saved now. Parts not chosen stay as they are.'),
      h('div', { class: 'inline-buttons' },
        h('button', {
          class: 'primary',
          onclick: () => {
            const parts = importParts.chosen();
            if (parts.length === 0) {
              return;
            }
            store.importData(pending.text, parts);
            pendingImport = undefined;
            importMessage = `Imported: ${parts.map((part) => DATA_PART_LABELS[part]).join(', ')}.`;
            render();
          },
        }, 'Import'),
        h('button', { onclick: () => { pendingImport = undefined; render(); } }, 'Cancel'),
      ),
    );
  }
  const importSection = h('section', { class: 'settings-section' },
    h('h2', {}, 'Import'),
    h('p', { class: 'muted' }, 'Loads data from an export file. You choose which parts to load.'),
    pendingImport ? null : fileInput,
    importBody,
    importMessage ? h('p', { class: 'message' }, importMessage) : null,
  );

  const resetParts = partCheckboxes(DATA_PARTS, 'reset');
  for (const box of resetParts.element.querySelectorAll('input')) {
    box.checked = false;
  }
  const resetSection = h('section', { class: 'settings-section' },
    h('h2', {}, 'Reset'),
    h('p', { class: 'muted' }, 'Clears the chosen data on this device. Export first to keep a copy.'),
    resetParts.element,
    h('button', {
      class: 'danger',
      onclick: () => {
        const parts = resetParts.chosen();
        if (parts.length === 0) {
          return;
        }
        const names = parts.map((part) => DATA_PART_LABELS[part]).join(', ');
        if (window.confirm(`Reset ${names}? This cannot be undone.`)) {
          store.reset(parts);
        }
      },
    }, 'Reset'),
  );

  return h('div', { class: 'settings-page' },
    // Phones and tablets always need a hold to start, so there is nothing to choose there.
    isTouchDevice() ? null : h('section', { class: 'settings-section' },
      h('h2', {}, 'Timer'),
      h('label', { class: 'checkbox-row' }, holdBox, 'Hold for at least 0.6 seconds, then release to start'),
    ),
    h('section', { class: 'settings-section' },
      h('h2', {}, 'Trainer'),
      h('label', { class: 'checkbox-row' }, advanceBox, 'Save the time and go to the next case as soon as the timer stops'),
      h('h3', {}, 'Setup sequence'),
      radioGroup<SetupMode>('setup-mode', [
        ['shortest', 'Shortest: the fewest moves that create the case'],
        ['oll', 'OLL alg: another case’s alg (or two) that creates the case, so you practice both'],
      ], settings.setupMode, (setupMode) => store.updateSettings({ setupMode })),
      h('h3', {}, 'Case weighting'),
      radioGroup<Weighting>('weighting', [
        ['rotation', 'Rotation: every selected case comes up once, in random order, before any repeats'],
        ['equal', 'Equal: every selected case is equally likely'],
        ['realistic', 'Realistic: cases come up as often as in real solves'],
      ], settings.weighting, (weighting) => store.updateSettings({ weighting })),
    ),
    exportSection,
    importSection,
    resetSection,
  );
}
