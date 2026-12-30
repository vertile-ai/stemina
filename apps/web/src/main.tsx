import '@fontsource-variable/geist';
import '@fontsource/unbounded/600.css';
import '@fontsource/unbounded/700.css';
import iconFont from './fonts/material-symbols-rounded.woff2?url';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { applyStoredTheme } from './app/theme';
import { tracker } from './lib/track';
import './theme.css';

// The desktop shell (apps/desktop) exposes window.desktop; the desktop: variant styles against it.
if ((window as { desktop?: unknown }).desktop) document.documentElement.classList.add('is-desktop');
applyStoredTheme();

// The icon font is only requested once the first icon renders, which waits for /api/me. Start it now so the icons
// are there with the sidebar. Same URL as the @font-face in theme.css, so the browser uses this one download.
const preload = Object.assign(document.createElement('link'), { rel: 'preload', as: 'font', type: 'font/woff2', href: iconFont, crossOrigin: 'anonymous' });
document.head.append(preload);

// A tab opened before a deploy still asks for the old build's screen chunks, which the new deploy no longer serves.
// Vite reports that as vite:preloadError; reload to pick up the current build. The timestamp stops a reload loop when
// the chunk is missing for another reason.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('chunk-reload-at') ?? 0);
  if (Date.now() - last < 10_000) return;
  sessionStorage.setItem('chunk-reload-at', String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

tracker.start(); // page views, clicks, dwell and errors; see lib/track.ts
createRoot(document.getElementById('root')!).render(<App />);
