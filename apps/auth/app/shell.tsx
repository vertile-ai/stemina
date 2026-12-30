import { WorkspaceCover } from './workspace-cover';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { isClasses, themeFor } from '../lib/theme';

const manrope = localFont({ src: './fonts/manrope/Manrope.ttf', weight: '700 800', variable: '--font-manrope' });
const plex = localFont({ src: './fonts/ibmplexsans/IBMPlexSans.woff2', weight: '400 600', variable: '--font-plex' });
// Stemina's web app faces (stemina apps/web/src/main.tsx): Geist for text, Unbounded for headings. Classes uses Geist.
const geist = localFont({ src: './fonts/geist/Geist.woff2', weight: '100 900', variable: '--font-geist' });
const unbounded = localFont({ src: './fonts/unbounded/Unbounded.woff2', weight: '600 700', variable: '--font-unbounded' });

// The VERTILE.AI wordmark for the "Powered by" line (from vertile-landing app/ui/logo.tsx, via Macey's app/src/vertile.ts).
const VERTILE_URL = 'https://vertile.ai/products/macey/';
const VERTILE_VIEWBOX = '0 -6 944.7 106';
const VERTILE_RATIO = 944.7 / 106;
const VERTILE_PATH =
  'M0 -6L26.3 3.7L68.4 48.4L134.9 14.3L63.1 79.5ZM38.9 9L75.5 22.9L144.7 -0.7L71 44ZM67.1 85.3L116.5 41.3L77.6 100ZM158.7 0L176.7 0L168.7 16L174.7 16L174.7 42L176.7 42L168.7 58L174.7 58L174.7 84L176.7 84L168.7 100L158.7 100ZM181.7 0L250.7 0L242.7 16L173.7 16ZM181.7 42L236.7 42L228.7 58L173.7 58ZM181.7 84L250.7 84L242.7 100L173.7 100ZM270.7 0L288.7 0L280.7 16L286.7 16L286.7 42L288.7 42L280.7 58L286.7 58L286.7 100L270.7 100ZM293.7 0L354.7 0L370.7 16L370.7 42L354.7 58L285.7 58L293.7 42L348.7 42L354.7 36L354.7 22L348.7 16L285.7 16ZM322.7 64L342.7 64L376.7 100L356.7 100ZM394.7 0L494.7 0L488.7 16L400.7 16ZM436.7 26L452.7 20L452.7 100L436.7 100ZM512.7 0L528.7 0L528.7 100L512.7 100ZM548.7 0L564.7 0L564.7 84L566.7 84L558.7 100L548.7 100ZM571.7 84L638.7 84L630.7 100L563.7 100ZM656.7 0L674.7 0L666.7 16L672.7 16L672.7 42L674.7 42L666.7 58L672.7 58L672.7 84L674.7 84L666.7 100L656.7 100ZM679.7 0L748.7 0L740.7 16L671.7 16ZM679.7 42L734.7 42L726.7 58L671.7 58ZM679.7 84L748.7 84L740.7 100L671.7 100ZM762.7 84L778.7 84L778.7 100L762.7 100ZM792.7 100L842.7 0L858.7 0L908.7 100L890.7 100L850.7 20L810.7 100ZM836.7 62L865.7 62L872.7 76L829.7 76ZM928.7 0L944.7 0L944.7 100L928.7 100Z';

const MARK = '/brands/macey-mark.svg';

// Inside the clinic's Electron window (titleBarStyle 'hidden') the app bar is the title bar: on macOS it must clear
// the traffic lights. Runs before paint so the bar does not shift.
const DESKTOP_SCRIPT = `if(/Electron/.test(navigator.userAgent))document.documentElement.classList.add('is-desktop',/Mac/.test(navigator.platform)?'is-mac':'is-win')`;

function PoweredBy({ href = VERTILE_URL }: { href?: string }) {
  return (
    <a className="powered" href={href} target="_blank" rel="noopener">
      Powered by
      <svg viewBox={VERTILE_VIEWBOX} height={10} width={10 * VERTILE_RATIO} fill="currentColor" role="img" aria-label="Vertile.ai">
        <path d={VERTILE_PATH} />
      </svg>
    </a>
  );
}

/** The page chrome for the client of the page's OAuth query (lib/theme.ts). */
export function Shell({ clientId, children, classesLogin }: { classesLogin?: boolean; clientId: string | null | undefined; children: ReactNode }) {
  const theme = themeFor(clientId);
  if (theme === 'macey-patient') {
    return (
      <div className={`shell ${manrope.variable}`} data-theme={theme} data-brand="Macey">
        <meta name="theme-color" content="#fff5f8" />
        <svg className="blobs" viewBox="0 0 390 330" aria-hidden="true">
          <path d="M290 -30c80 0 130 70 100 140s-110 80-150 40-50-100-20-140 30-40 70-40z" fill="#ffd3e2" />
          <path d="M-40 160c20-60 110-80 150-40s20 100-40 120-130-20-110-80z" fill="#ffe4d3" opacity=".8" />
        </svg>
        <main>
          <img className="logo" src={MARK} alt="" />
          {children}
        </main>
        <PoweredBy />
      </div>
    );
  }
  if (theme === 'macey-clinic') {
    return (
      <div className={`shell ${manrope.variable} ${plex.variable}`} data-theme={theme} data-brand="Macey">
        <script dangerouslySetInnerHTML={{ __html: DESKTOP_SCRIPT }} />
        <header className="app-bar">
          <img src={MARK} alt="" />
          <strong>Macey</strong>
        </header>
        <main>
          <div className="panel">{children}</div>
        </main>
        <footer>
          <PoweredBy />
        </footer>
      </div>
    );
  }
  if (theme === 'stemina') {
    // Stemina's own sign-in screen (stemina apps/web/src/screens/auth/Auth.tsx) in its default dark theme.
    return (
      <div className={`shell ${geist.variable} ${unbounded.variable}`} data-theme={theme} data-brand="Stemina">
        <meta name="theme-color" content="#131418" />
        <main>
          <img className="logo" src="/brands/stemina-wordmark.png" alt="STEMina" />
          {children}
        </main>
      </div>
    );
  }
  if (isClasses(theme)) {
    // Stemina Classes (stemina apps/classes-web/public/styles.css): light, dark when the device is dark. Students get
    // the indigo "Restrained" wordmark, parents the "Single colour" one (design/classes/assets/stemina-wordmark-classes).
    const mark = `https://stemina-classes.vercel.app/brands/${theme}`;
    if (classesLogin) {
      const role = theme.split('-').at(-1)!;
      return <div className={`shell classes-login ${geist.variable}`} data-theme={theme} data-brand="Stemina Classes">
        <header><picture><source srcSet={mark + '-dark.svg'} media="(prefers-color-scheme: dark)" /><img src={mark + '-light.svg'} alt="Stemina Classes" /></picture></header>
        <main><WorkspaceCover role={role} /><div className="workspace-form"><div className="role-mark"><RoleIcon role={role} /></div>{children}</div></main>
      </div>;
    }
    return (
      <div className={`shell ${geist.variable}`} data-theme={theme} data-brand="Stemina Classes">
        <meta name="theme-color" content="#f7f8fa" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#12151b" media="(prefers-color-scheme: dark)" />
        <main>
          <picture className="logo">
            <source srcSet={`${mark}-dark.svg`} media="(prefers-color-scheme: dark)" />
            <img src={`${mark}-light.svg`} alt="Stemina Classes" />
          </picture>
          {children}
        </main>
      </div>
    );
  }
  return (
    <div className={`vertile-shell ${geist.variable}`} data-brand="Vertile">
      <meta name="theme-color" content="#0b0c0e" />
      <header className="vertile-bar">
        <a href="https://vertile.ai/" aria-label="Vertile.ai homepage">
          <svg viewBox={VERTILE_VIEWBOX} width="142" fill="currentColor" aria-hidden="true"><path d={VERTILE_PATH} /></svg>
        </a>
        <span>Account</span>
      </header>
      <main>{children}</main>
    </div>
  );
}

function RoleIcon({ role }: { role: string }) {
  return <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {role === 'student' ? <path d="m2 10 10-5 10 5-10 5zM6 12v5q6 5 12 0v-5M22 10v7"/> :
      role === 'teacher' ? <><rect x="3" y="3" width="18" height="13" rx="2"/><path d="m7 11 3-3 3 2 4-4M12 16v4m-4 2 4-2 4 2"/></> :
      <><circle cx="9" cy="8" r="3"/><circle cx="17" cy="10" r="2.5"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m1-6a5 5 0 0 1 5 5v1"/></>}
  </svg>;
}
