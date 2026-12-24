// Small helpers for building and updating DOM elements without a framework.

import morphdom from 'morphdom';

type Child = Node | string | number | null | undefined | false;
type Attributes = Record<string, string | number | boolean | EventListener | null | undefined>;

// The event handlers that h() elements use. updateChildren carries these over, so a new one must be added here.
const HANDLER_NAMES = ['onclick', 'onchange', 'ontoggle', 'onmousedown', 'onpointerdown', 'onpointerup', 'onpointercancel'] as const;
type HandlerName = (typeof HANDLER_NAMES)[number];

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
      // Set as a property rather than a listener, so updateChildren can move it to another element.
      element[name.toLowerCase() as HandlerName] = value;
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

// Changes an element's children to match new ones, keeping the existing elements where it can. A button
// that is replaced as it is tapped never shows its pressed state, so pages render through this.
// Handlers must use event.currentTarget rather than the element they were created with, which may
// not be the one on the page. Anything holding an open alg editor is replaced, since the editor's
// code refers to its own elements.
export function updateChildren(parent: HTMLElement, ...children: Node[]): void {
  const next = parent.cloneNode(false) as HTMLElement;
  next.append(...children);
  morphdom(parent, next, {
    childrenOnly: true,
    onBeforeElUpdated: (from, to) => {
      if (from.matches('.case-card') && (from.querySelector('.alg-editor') || to.querySelector('.alg-editor'))) {
        from.replaceWith(to);
        return false;
      }
      for (const name of HANDLER_NAMES) {
        (from as Record<HandlerName, unknown>)[name] = to[name];
      }
      if (from instanceof HTMLInputElement && to instanceof HTMLInputElement) {
        from.indeterminate = to.indeterminate;
      }
      return true;
    },
  });
}

// Handlers for a button that never holds focus, so Space stays free for a page's own shortcuts. The press
// is kept from focusing the button, since taking focus off it afterwards would end its pressed state.
export function unfocusedClick(onClick: () => void): { onmousedown: EventListener; onclick: EventListener } {
  return {
    onmousedown: (event) => {
      event.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur();
    },
    onclick: (event) => {
      // A click made with the keyboard has no press count, and its button does have focus.
      if ((event as MouseEvent).detail === 0) {
        (event.currentTarget as HTMLElement).blur();
      }
      onClick();
    },
  };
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
