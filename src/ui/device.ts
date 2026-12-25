// True on phones and tablets, where the main pointer is a finger. Browsers cannot report whether a
// keyboard is attached, so this also stands in for having no keyboard.
export function isTouchDevice(): boolean {
  return window.matchMedia('(pointer: coarse)').matches;
}

// True when the window is narrow enough for the phone layout. The width matches the phone media query
// in src/style.css.
export function isPhoneWidth(): boolean {
  return window.matchMedia('(max-width: 760px)').matches;
}

// The key to show after a control's label, such as " (r)". It is empty on touch devices.
export function shortcutHint(key: string): string {
  return isTouchDevice() ? '' : ` (${key})`;
}
