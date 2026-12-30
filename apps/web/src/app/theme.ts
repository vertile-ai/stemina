// Dark is the default (boards). The toggle stores the choice locally and on the profile, and sets data-theme on
// <html>, which swaps every colour token in theme.css.
import { useSyncExternalStore } from 'react';

export type Theme = 'dark' | 'light';
const KEY = 'stemina.theme';
const listeners = new Set<() => void>();

// Both released skins have daylight palettes. Keep the device's Classic preference intact.
const read = (): Theme => (document.documentElement.dataset.skin || localStorage.getItem(KEY) === 'light' ? 'light' : 'dark');

export function applyStoredTheme() {
  setTheme(read(), false);
}

export function setTheme(t: Theme, persist = true) {
  if (persist) localStorage.setItem(KEY, t);
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim());
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Two different skins can both resolve to Light Mode.
export function useSkin() {
  return useSyncExternalStore(subscribe, () => document.documentElement.dataset.skin);
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const t = useSyncExternalStore(subscribe, read, () => 'dark' as Theme);
  return [t, setTheme];
}

/** Expand from the control that equipped the skin. Commit the new palette under the full cover. */
export async function showSkinArrival({ id, name }: { id: string; name: string }) {
  const current = document.documentElement.dataset.skin ?? read();
  if (id === current || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const tile = document.querySelector(`.skin-tile[data-preview="${id}"]`);
  const control = tile ?? document.querySelector('.classic-theme-toggle');
  if (!control) return;
  const rect = control.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

  const cover = document.createElement('div');
  cover.className = 'skin-arrival';
  cover.dataset.arrival = id;
  cover.setAttribute('aria-hidden', 'true');
  const title = document.createElement('span');
  title.textContent = name;
  cover.append(title);
  document.body.append(cover);

  const circle = (r: number) => `circle(${r}px at ${x}px ${y}px)`;
  await cover.animate({ clipPath: [circle(0), circle(radius)] }, {
    duration: 410, easing: 'cubic-bezier(.56,.04,.26,1)',
  }).finished;
  const exit = cover.animate({ opacity: [1, 0], transform: ['scale(1)', 'scale(1.07)'] }, {
    delay: tile ? 690 : 210, duration: 310, easing: 'ease-in', fill: 'forwards',
  });
  exit.onfinish = () => cover.remove();
}
