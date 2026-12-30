import { skinCatalog, skinRuleText } from '@app/shared';
import { ArrowRight, ArrowUpRight, Check, ChevronDown, Moon, Palette, Sun, X } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { PLAY_URL, wrap } from './home/ui';

// Prerender only the public defaults. The server can release a new skin after the site is built.
const defaults = skinCatalog();
let catalog = defaults;
type Choice = (typeof catalog.choices)[number]['id'];
const previewKey = 'stemina.landing.preview';
let baseMode: 'dark' | 'light' = 'dark';

function previewId() {
  let id = new URLSearchParams(location.search).get('skin');
  try {
    id ??= sessionStorage.getItem(previewKey);
  } catch {}
  return id;
}

// Only a preview that needs the server can still change the hero layout after mount.
export let pendingPreview: Promise<void> | undefined;

// A preview lasts for this tab. It never replaces the regular mode or equips a Play skin.
export function restoreSkin() {
  // The head applies the saved mode before the prerendered page paints.
  if (document.documentElement.dataset.theme === 'light') baseMode = 'light';
  const id = previewId();
  const release = defaults.releases.find((s) => s.id === id);
  if (release) select(release.id);

  const loaded = loadReleases();
  if (id && !release) pendingPreview = loaded;
  return loaded;
}

async function loadReleases() {
  try {
    const response = await fetch('/api/skins', { credentials: 'omit' });
    if (!response.ok || (await response.json()).christmasSkin !== true) return;
  } catch {
    return; // The static site and Sunrail preview still work if Play is unavailable.
  }
  catalog = skinCatalog(true);
  // A choice made while the request was in flight takes precedence over a saved preview.
  if (previewId() === 'christmas') select('christmas');
  else window.dispatchEvent(new Event('skinchange'));
}

function select(choice: Choice) {
  const root = document.documentElement;
  const starter = choice === 'dark' || choice === 'light';
  if (starter) {
    baseMode = choice;
    root.dataset.theme = choice;
    delete root.dataset.skin;
  } else {
    root.dataset.theme = 'light';
    root.dataset.skin = choice;
  }

  try {
    if (starter) {
      localStorage.setItem('stemina.landing.mode', choice);
      sessionStorage.removeItem(previewKey);
    } else {
      sessionStorage.setItem(previewKey, choice);
    }
  } catch {
    // The public tools and previews still work with browser storage disabled.
  }
  const url = new URL(location.href);
  if (starter) url.searchParams.delete('skin');
  else if (url.pathname === '/') url.searchParams.set('skin', choice);
  if (url.href !== location.href) history.replaceState(history.state, '', url);
  window.dispatchEvent(new Event('skinchange'));
}

function subscribe(listener: () => void) {
  window.addEventListener('skinchange', listener);
  return () => window.removeEventListener('skinchange', listener);
}

function useSkinCatalog() {
  return useSyncExternalStore(subscribe, () => catalog, () => defaults);
}

export function useSiteSkin() {
  return useSyncExternalStore(subscribe, () => {
    const { skin, theme } = document.documentElement.dataset;
    return skin ?? theme;
  }, () => 'dark');
}

export function SkinPicker() {
  const current = useSiteSkin();
  const { choices } = useSkinCatalog();
  return (
    <details className="skin-picker relative z-10" onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
    }} onKeyDown={(e) => {
      if (e.key === 'Escape') {
        e.currentTarget.open = false;
        e.currentTarget.querySelector('summary')?.focus();
      }
    }}>
      <summary aria-label="Skins" title="Skins" className="flex min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-12 text-sm font-semibold">
        <Palette size={19} aria-hidden />
        <span className="hidden tablet:inline">Skins</span>
        <ChevronDown size={14} aria-hidden className="hidden tablet:block" />
      </summary>
      <div className="skin-options absolute top-full mt-2 w-60 rounded-16 border border-line bg-surface p-2 text-ink">
        {choices.map((mode) => (
          <button key={mode.id} type="button" aria-pressed={current === mode.id}
            className="flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-12 px-2 text-left text-sm font-semibold hover:bg-track aria-pressed:bg-selected"
            onClick={(e) => {
              select(mode.id);
              const picker = e.currentTarget.closest('details')!;
              picker.open = false;
              picker.querySelector('summary')?.focus();
            }}>
            <span data-preview={mode.id} className="skin-swatch flex size-9 items-center justify-center rounded-8">
              {mode.id === 'dark' && <Moon aria-hidden size={18} />}
              {mode.id === 'light' && <Sun aria-hidden size={18} />}
            </span>
            <span className="flex-1">{mode.name}{'rule' in mode && <span className="block text-xs font-normal text-muted">Free preview</span>}</span>
            {current === mode.id && <Check aria-hidden size={18} className="text-brand-ink" />}
          </button>
        ))}
      </div>
    </details>
  );
}

export function SkinPreviewLinks() {
  const current = useSiteSkin();
  const { releases } = useSkinCatalog();
  if (!releases.some(s => s.id === current)) return null;
  return (
    <>
      {current === 'christmas' && <a href="#champions" className="release-description font-semibold underline underline-offset-4">See all 12 outfits</a>}
      <a href={`${PLAY_URL}/profile#skins`} className="release-link">View in Play <ArrowUpRight size={16} aria-hidden /></a>
    </>
  );
}

export function SkinAnnouncement() {
  const current = useSiteSkin();
  const { releases, latest } = useSkinCatalog();
  const active = releases.find((s) => s.id === current);
  const skin = active ?? latest;
  return (
    <aside data-preview={skin.id} className="skin-release relative z-1" aria-label="Skin announcement">
      <div className={`${wrap} release-content`}>
        <div className="flex min-w-0 flex-col">
          <span className="release-label">
            {active ? 'Previewing' : 'New skin'}<span className="release-level"> · {skin.rule.days} days</span>
          </span>
          <strong className="release-title">{skin.name}</strong>
        </div>
        {active?.id !== 'christmas' && <span className="release-description">Unlock in Play: {skinRuleText(skin.rule)}</span>}
        <SkinPreviewLinks />
        <button type="button" className="release-action" onClick={() => select(active ? baseMode : skin.id)}>
          {active ? <>Exit preview <X size={16} aria-hidden /></> : <>Try it <ArrowRight size={16} aria-hidden /></>}
        </button>
      </div>
    </aside>
  );
}
