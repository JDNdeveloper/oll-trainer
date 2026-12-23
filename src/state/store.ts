// All saved data, kept in localStorage under one key, plus the JSON export and import.

import { CASES } from '../data/cases.ts';

export type Status = 'unlearned' | 'learning' | 'finished';
export const STATUSES: Status[] = ['unlearned', 'learning', 'finished'];

// The status that cycling moves to, going back to the first after the last.
export function nextStatus(status: Status): Status {
  return STATUSES[(STATUSES.indexOf(status) + 1) % STATUSES.length];
}

export type SetupMode = 'shortest' | 'oll';
export type Weighting = 'rotation' | 'equal' | 'realistic';

export interface Selection {
  // "status" drills every case with one of the chosen statuses. "cases" drills hand-picked cases.
  mode: 'status' | 'cases';
  statuses: Status[];
  cases: number[];
}

export interface Settings {
  // Only applies on desktop. Phones and tablets always need a hold.
  holdToStart: boolean;
  // Stopping the timer saves the time and goes to the next case, with no Success step.
  advanceOnStop: boolean;
  weighting: Weighting;
  setupMode: SetupMode;
  selection: Selection;
}

export interface CaseData {
  status: Status;
  // A custom alg typed by the user. The video's alg is used when this is absent.
  customAlg?: string;
}

export interface TimeEntry {
  id: string;
  milliseconds: number;
  // Epoch milliseconds when the solve was saved.
  savedAt: number;
}

export interface AppData {
  settings: Settings;
  caseData: Record<number, CaseData>;
  times: Record<number, TimeEntry[]>;
}

export type DataPart = 'settings' | 'caseData' | 'times';
export const DATA_PARTS: DataPart[] = ['settings', 'caseData', 'times'];
export const DATA_PART_LABELS: Record<DataPart, string> = {
  settings: 'Settings',
  caseData: 'Case data (statuses, custom algs, orientations)',
  times: 'Solve times',
};

const STORAGE_KEY = 'oll-trainer';
const EXPORT_FORMAT = 'oll-trainer-export';
const EXPORT_VERSION = 1;

export function defaultSettings(): Settings {
  return {
    holdToStart: false,
    advanceOnStop: true,
    weighting: 'rotation',
    setupMode: 'shortest',
    selection: { mode: 'status', statuses: ['learning'], cases: [] },
  };
}

function defaultCaseData(): Record<number, CaseData> {
  const result: Record<number, CaseData> = {};
  for (const ollCase of CASES) {
    result[ollCase.number] = { status: 'unlearned' };
  }
  return result;
}

function defaultData(): AppData {
  return { settings: defaultSettings(), caseData: defaultCaseData(), times: {} };
}

// Fills in anything missing from stored or imported data, so older or partial data still loads.
function withDefaults(data: Partial<AppData>): AppData {
  const defaults = defaultData();
  const settings = { ...defaults.settings, ...(data.settings ?? {}) };
  settings.selection = { ...defaults.settings.selection, ...(data.settings?.selection ?? {}) };
  const caseData = { ...defaults.caseData };
  for (const [number, entry] of Object.entries(data.caseData ?? {})) {
    if (caseData[Number(number)] && entry && STATUSES.includes(entry.status)) {
      caseData[Number(number)] = entry;
    }
  }
  return { settings, caseData, times: data.times ?? {} };
}

type Listener = () => void;

class Store {
  private data: AppData;
  private listeners = new Set<Listener>();

  constructor() {
    this.data = this.load();
  }

  private load(): AppData {
    try {
      const text = localStorage.getItem(STORAGE_KEY);
      return text ? withDefaults(JSON.parse(text)) : defaultData();
    } catch {
      return defaultData();
    }
  }

  private save(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    for (const listener of this.listeners) {
      listener();
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get settings(): Settings {
    return this.data.settings;
  }

  updateSettings(change: Partial<Settings>): void {
    this.data.settings = { ...this.data.settings, ...change };
    this.save();
  }

  updateSelection(change: Partial<Selection>): void {
    this.updateSettings({ selection: { ...this.data.settings.selection, ...change } });
  }

  caseData(number: number): CaseData {
    return this.data.caseData[number];
  }

  setStatus(number: number, status: Status): void {
    this.data.caseData[number] = { ...this.data.caseData[number], status };
    this.save();
  }

  // Saves a custom alg. An absent or empty alg goes back to the video's alg.
  setCustomAlg(number: number, alg: string | undefined): void {
    const entry: CaseData = { status: this.caseData(number).status };
    if (alg && alg.trim()) {
      entry.customAlg = alg.trim();
    }
    this.data.caseData[number] = entry;
    this.save();
  }

  times(number: number): TimeEntry[] {
    return this.data.times[number] ?? [];
  }

  addTime(number: number, milliseconds: number): TimeEntry {
    const entry: TimeEntry = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      milliseconds,
      savedAt: Date.now(),
    };
    this.data.times[number] = [...this.times(number), entry];
    this.save();
    return entry;
  }

  removeTime(number: number, id: string): void {
    this.data.times[number] = this.times(number).filter((entry) => entry.id !== id);
    this.save();
  }

  setTimes(number: number, times: TimeEntry[]): void {
    this.data.times[number] = times;
    this.save();
  }

  exportData(parts: DataPart[]): string {
    const payload: Record<string, unknown> = { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: new Date().toISOString() };
    for (const part of parts) {
      payload[part] = this.data[part];
    }
    return JSON.stringify(payload, null, 2);
  }

  // Returns the parts an export file contains, or throws if the file is not an export.
  static partsInExport(text: string): DataPart[] {
    const payload = JSON.parse(text);
    if (payload?.format !== EXPORT_FORMAT) {
      throw new Error('This file is not an OLL Trainer export.');
    }
    return DATA_PARTS.filter((part) => payload[part] !== undefined);
  }

  // Replaces each chosen part with the one in the export. Parts not chosen stay as they are.
  importData(text: string, parts: DataPart[]): void {
    const payload = JSON.parse(text);
    const imported = withDefaults(payload);
    for (const part of parts) {
      if (payload[part] === undefined) {
        continue;
      }
      if (part === 'settings') {
        this.data.settings = imported.settings;
      } else if (part === 'caseData') {
        this.data.caseData = imported.caseData;
      } else {
        this.data.times = imported.times;
      }
    }
    this.save();
  }

  reset(parts: DataPart[]): void {
    const defaults = defaultData();
    for (const part of parts) {
      if (part === 'settings') {
        this.data.settings = defaults.settings;
      } else if (part === 'caseData') {
        this.data.caseData = defaults.caseData;
      } else {
        this.data.times = defaults.times;
      }
    }
    this.save();
  }
}

export const store = new Store();
export const partsInExport = Store.partsInExport;
