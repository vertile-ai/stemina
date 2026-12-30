import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { PLAY_URL } from './home/ui';
import { SteminaLogo } from './Logo';
import { SkinPicker, SkinPreviewLinks } from './Skins';
import { ATAR_BASE } from './states';
import { wrap } from './ui';

export function SiteHeader({ page }: { page: 'home' | 'topics' | 'atar' | 'periodic-table' }) {
  const [open, setOpen] = useState(false);
  const home = page === 'home';
  const link = home ? 'text-ink-2 hover:text-ink' : 'text-on-navy-2 hover:text-on-navy';
  return (
    <header className={home ? 'relative z-2 border-b border-transparent' : 'relative z-2 border-b border-navy-line bg-navy text-on-navy'}>
      <div className={`${wrap} site-header-row flex items-center gap-2 py-2 lg:gap-6 lg:py-3`}>
        <a href="/" aria-label="Stemina home" className="flex h-6 min-w-0 max-w-32 flex-1 items-center sm:h-7 sm:w-37 sm:max-w-none sm:flex-none">
          <SteminaLogo className="h-full" onNavy={!home} />
        </a>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4 lg:order-last">
          <SkinPicker />
          <a href={`${PLAY_URL}/sign-in`} className={`hidden text-sm font-semibold tablet:block ${link}`}>Sign in</a>
          <a href={`${PLAY_URL}/sign-up`} className={`inline-flex h-10 items-center justify-center px-3 text-sm font-semibold sm:h-11 sm:px-4 ${home ? 'rounded-12 bg-brand text-on-brand shadow-press' : 'rounded-sm bg-accent text-on-accent'}`}>Play free</a>
        </div>
        <nav aria-label="Site" className="relative shrink-0 text-sm font-semibold"
          onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
          onKeyDown={e => {
            if (open && e.key === 'Escape') {
              setOpen(false);
              e.currentTarget.querySelector('button')?.focus();
            }
          }}>
          <button type="button" className="flex size-10 cursor-pointer items-center justify-center rounded-12 lg:hidden"
            aria-label="Site menu" aria-expanded={open} aria-controls="site-links"
            onClick={e => { e.currentTarget.focus(); setOpen(!open); }}>
            {open ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
          </button>
          <div id="site-links" className={`site-links ${open ? 'flex' : 'hidden'} lg:flex lg:gap-4 ${link}`}
            onClick={() => setOpen(false)}>
            <a href="/#ask">Ask Mina</a>
            <a href="/#game">Arena</a>
            <a href="/tools/topics" aria-current={page === 'topics' ? 'location' : undefined}>Topics</a>
            <a href="/tools/periodic-table" aria-current={page === 'periodic-table' ? 'location' : undefined}>Periodic table</a>
            <a href={ATAR_BASE} aria-current={page === 'atar' ? 'location' : undefined}>ATAR Calculator</a>
            {home && <SkinPreviewLinks />}
            <a href={`${PLAY_URL}/sign-in`} className="tablet:hidden">Sign in</a>
          </div>
        </nav>
      </div>
    </header>
  );
}
