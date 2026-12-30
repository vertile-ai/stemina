// The footer of every public page: contact email, site links and the page's own disclaimer.
import { Mail } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import { HONOUR_BASE } from './data/nsw-honour';
import { PLAY_URL } from './home/ui';
import { SteminaLogo } from './Logo';
import { ATAR_BASE, SOURCES_PATH } from './states';
import { wrap } from './ui';

const EMAIL = 'hello@stemina.com.au';

const columns: { title: string; links: [label: string, href: string][] }[] = [
  {
    title: 'Play',
    links: [
      ['Play free', `${PLAY_URL}/sign-up`],
      ['Sign in', `${PLAY_URL}/sign-in`],
      ['Ask Mina', '/#ask'],
      ['Arena', '/#game'],
    ],
  },
  {
    title: 'Free tools',
    links: [
      ['Topics', '/tools/topics'],
      ['Periodic table', '/tools/periodic-table'],
      ['ATAR calculators', ATAR_BASE],
      ['HSC honour roll', HONOUR_BASE],
      ['ATAR data sources', SOURCES_PATH],
    ],
  },
  {
    title: 'Policies',
    links: [
      ['Terms of Use', '/terms/'],
      ['Privacy Policy', '/privacy/'],
      ['Accessibility', '/accessibility/'],
    ],
  },
];

// `game`: the home page's dark game colours. `paper`: topics, the periodic table and the policies. `navy`: the ATAR pages.
const tones = {
  game: { root: 'border-t border-track text-muted', rule: 'border-track', strong: 'text-ink', link: 'text-ink-2 hover:text-ink' },
  paper: { root: 'border-t border-line text-muted', rule: 'border-line', strong: 'text-ink', link: 'text-ink-2 hover:text-ink' },
  navy: { root: 'bg-navy text-on-navy-2', rule: 'border-navy-line', strong: 'text-on-navy', link: 'text-on-navy-2 hover:text-on-navy' },
};

/** `note`: the page's disclaimer. `onSources`: in-app navigation to the sources page; without it the link loads the page. */
export function SiteFooter({
  tone,
  note = 'Independent. Not affiliated with any curriculum authority or exam board.',
  onSources,
}: {
  tone: keyof typeof tones;
  note?: ReactNode;
  onSources?: (e: MouseEvent) => void;
}) {
  const t = tones[tone];
  return (
    <footer className={`text-sm ${t.root}`}>
      <div className={`${wrap} grid gap-8 pt-10 pb-8 sm:grid-cols-[1.4fr_1fr_1fr_1fr]`}>
        <div className="max-w-sm">
          <a href="/" aria-label="Stemina home" className={`inline-block ${t.strong}`}>
            <SteminaLogo className="h-6 w-auto" onNavy={tone === 'navy'} />
          </a>
          <p className={`mt-3 ${t.link}`}>
            STEM for Years 7 to 12, played like a game. Free lessons and ATAR tools for Australian students.
          </p>
          <h2 className={`mt-6 font-semibold ${t.strong}`}>Contact</h2>
          <a
            href={`mailto:${EMAIL}`}
            className={`mt-2 inline-flex items-center gap-2 font-semibold underline underline-offset-4 ${t.strong}`}
          >
            <Mail aria-hidden className="size-4" />
            {EMAIL}
          </a>
          <p className="mt-2">Questions, corrections or school enquiries.</p>
        </div>
        {columns.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className={`font-semibold ${t.strong}`}>{col.title}</h2>
            <ul className="mt-3 space-y-2">
              {col.links.map(([label, href]) => (
                <li key={href}>
                  <a href={href} onClick={href === SOURCES_PATH ? onSources : undefined} className={t.link}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className={`${wrap} flex flex-col gap-2 border-t py-6 sm:flex-row sm:justify-between sm:gap-8 ${t.rule}`}>
        <span className="shrink-0">© {new Date().getFullYear()} Stemina · Vertile AI Pty Ltd</span>
        <span className="sm:text-right">{note}</span>
      </div>
    </footer>
  );
}
