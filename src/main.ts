// Routes between the three pages using the URL hash.

import { renderAlgsPage } from './pages/algs.ts';
import { renderTrainerPage } from './pages/trainer.ts';
import { renderSettingsPage } from './pages/settings.ts';

type Route = 'algs' | 'train' | 'settings';

const PAGES: Record<Route, (root: HTMLElement) => () => void> = {
  algs: renderAlgsPage,
  train: renderTrainerPage,
  settings: renderSettingsPage,
};

const root = document.getElementById('app')!;
let unmount: (() => void) | undefined;

function currentRoute(): Route {
  const name = window.location.hash.replace(/^#\/?/, '');
  return name in PAGES ? (name as Route) : 'algs';
}

function show(): void {
  unmount?.();
  const route = currentRoute();
  for (const link of document.querySelectorAll<HTMLAnchorElement>('nav a')) {
    link.classList.toggle('active', link.dataset.route === route);
  }
  document.body.dataset.route = route;
  window.scrollTo(0, 0);
  unmount = PAGES[route](root);
}

// Safari on iPhone only applies :active styles when the page listens for touches.
document.addEventListener('touchstart', () => {}, { passive: true });

window.addEventListener('hashchange', show);
show();
