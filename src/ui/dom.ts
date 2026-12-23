// A small helper for building DOM elements without a framework.

type Child = Node | string | number | null | undefined | false;
type Attributes = Record<string, string | number | boolean | EventListener | null | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Attributes = {},
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) {
      continue;
    }
    if (name.startsWith('on') && typeof value === 'function') {
      element.addEventListener(name.slice(2).toLowerCase(), value);
    } else if (name === 'value' && 'value' in element) {
      (element as HTMLInputElement).value = String(value);
    } else if (name === 'checked' && 'checked' in element) {
      (element as HTMLInputElement).checked = Boolean(value);
    } else {
      element.setAttribute(name, value === true ? '' : String(value));
    }
  }
  appendChildren(element, children);
  return element;
}

function appendChildren(element: Element, children: (Child | Child[])[]): void {
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) {
      continue;
    }
    element.append(child instanceof Node ? child : String(child));
  }
}

// An icon from the site's Material Symbols font, which draws an icon for its name as a ligature. The
// font ships with the site, so the icon looks the same on every device, and it is drawn and smoothed
// like text. Only the icons in public/fonts/ exist. A mirrored icon points the other way.
export function icon(name: 'open_in_full' | 'play_arrow' | 'replay', mirrored = false): HTMLElement {
  return h('span', { class: `icon ${mirrored ? 'mirrored' : ''}`, 'aria-hidden': 'true' }, name);
}

// A button's label that phones hide, leaving only the icon beside it. Screen readers still read it.
export function phoneHiddenLabel(text: string): HTMLElement {
  return h('span', { class: 'phone-hidden-label' }, text);
}

export function svgElement(tag: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, String(value));
  }
  return element;
}

export function formatTime(milliseconds: number | undefined): string {
  if (milliseconds === undefined || !Number.isFinite(milliseconds)) {
    return '-';
  }
  const seconds = milliseconds / 1000;
  if (seconds < 60) {
    return seconds.toFixed(2);
  }
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds - minutes * 60).toFixed(2).padStart(5, '0')}`;
}

export function formatSolveCount(count: number): string {
  return `${count} ${count === 1 ? 'solve' : 'solves'}`;
}
