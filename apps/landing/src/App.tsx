import { SiteHeader } from './SiteHeader';
import { type MouseEvent, useEffect } from 'react';
import { SiteFooter } from './SiteFooter';
import type { SaceRow } from './lib/atar';
import { applyHead, atarHead } from './head';
import { usePath } from './lib/path';
import { useShareable } from './lib/share';
import ActCalculator from './sections/ActCalculator';
import Explained from './sections/Explained';
import Coverage from './sections/Coverage';
import Faq from './sections/Faq';
import HonourRoll from './sections/HonourRoll';
import HscCalculator from './sections/HscCalculator';
import QceCalculator from './sections/QceCalculator';
import SaceCalculator, { SACE_EMPTY } from './sections/SaceCalculator';
import SaceGrades from './sections/SaceGrades';
import { HscScaling, QceScaling, VceScaling } from './sections/Scaling';
import { TceScaling, WaceScaling } from './sections/ScalingTables';
import TceCalculator from './sections/TceCalculator';
import VceCalculator from './sections/VceCalculator';
import WaceCalculator from './sections/WaceCalculator';
import { ATAR_BASE, SOURCES_PATH, STATES, type StateInfo, calculatorLabel as labelFor, stateForPath } from './states';
import { Section, wrap } from './ui';

const APP_URL = 'https://play.stemina.com.au';
const INTRO: Record<string, string> = {
  nsw: 'Enter your HSC marks for scaled marks and an ATAR estimate across five years.',
  vic: 'Enter your study scores to see how each scales and what your aggregate is worth.',
  qld: 'Enter your subject results to see how each scales and your Tertiary Entrance Aggregate.',
  sace: 'Copy the scaled scores from your Tertiary Entrance Statement to work out your aggregate and ATAR.',
  wa: 'Enter the scaled scores from your TISC results to work out your Tertiary Entrance Aggregate and ATAR.',
  tas: 'Enter your courses and awards to see the course scores they earned, your TE score and your ATAR.',
  act: 'Enter the scaled scores from your Tertiary Entrance Statement for your aggregate. The ATAR conversion table is not published.',
};

export default function App({ initialPath }: { initialPath: string }) {
  const [path, navigate] = usePath(initialPath);
  const onSources = path.replace(/\/$/, '') === SOURCES_PATH;
  const state = stateForPath(path);
  const [saceRows, setSaceRows, shareSace] = useShareable<SaceRow[]>('atar.sace.rows', SACE_EMPTY);
  const go = (to: string) => (e: MouseEvent) => (e.preventDefault(), navigate(to));
  const calculatorLabel = labelFor(state);

  useEffect(() => applyHead(atarHead(path)), [path]);

  // In-page sections that exist on the current page, for the top bar.
  const sections: [id: string, label: string][] = onSources
    ? [
        ['coverage', 'What each state publishes'],
        ['faq', 'Questions'],
        ['privacy', 'Privacy'],
        ['contact', 'Contact'],
      ]
    : [
        ['calculator', 'Calculator'],
        ...(state.live ? ([['how', 'How it is calculated']] as [string, string][]) : []),
        ...(state.publishes.scaling && state.live ? ([['scaling', 'Scaling']] as [string, string][]) : []),
        ...(state.key === 'sace' ? ([['grades', 'Add your grades']] as [string, string][]) : []),
        ...(state.key === 'nsw' ? ([['honour', 'Honour roll']] as [string, string][]) : []),
      ];

  return (
    <>
      <SiteHeader page="atar" />
      <div className="bg-navy text-on-navy">
        <div className={wrap}>
          <nav aria-label="On this page" className="flex items-center gap-5 overflow-x-auto py-2 text-sm font-medium">
            {sections.map(([id, label]) => (
              <a key={id} href={`#${id}`} className="whitespace-nowrap text-on-navy-2 transition-colors duration-150 hover:text-on-navy">
                {label}
              </a>
            ))}
            <a
              href={SOURCES_PATH}
              onClick={go(SOURCES_PATH)}
              aria-current={onSources ? 'page' : undefined}
              className="ml-auto whitespace-nowrap text-on-navy-2 transition-colors duration-150 hover:text-on-navy aria-[current=page]:text-on-navy aria-[current=page]:underline aria-[current=page]:underline-offset-4"
            >
              Sources &amp; FAQ
            </a>
          </nav>
        </div>
      </div>

      {onSources ? (
        <main>
          <div className="bg-navy pt-5 pb-8 text-on-navy sm:pt-6 sm:pb-10">
            <div className={wrap}>
              <Breadcrumb current="Sources" />
              <h1 className="mt-3 font-display text-xl leading-tight font-semibold tracking-tight text-on-navy sm:text-2xl">
                About these calculators
              </h1>
              <p className="mt-2 max-w-[640px] text-sm text-on-navy-2 sm:text-base">
                Estimate an ATAR and check subject scaling from official state tables. Your page link can include your results.
              </p>
            </div>
          </div>
          <Coverage onNavigate={navigate} />
          <Faq />
          <Privacy />
          <Contact />
        </main>
      ) : (
        <main>
          <div className="bg-navy pt-5 text-on-navy sm:pt-6">
            <div className={wrap}>
              <Breadcrumb />
              <h1 className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 font-display text-xl leading-tight font-semibold tracking-tight text-on-navy sm:text-2xl">
                {state.region} {calculatorLabel}
                <span className="font-sans text-sm font-semibold tracking-normal text-on-navy-2">{state.certificate}</span>
              </h1>
              <p className="mt-2 max-w-[760px] text-sm text-on-navy-2">
                {INTRO[state.key] ?? `${state.region} is not on Stemina yet. Here is what ${state.centre} publishes.`} Stays in your
                browser.{' '}
                <a
                  href={SOURCES_PATH}
                  onClick={go(SOURCES_PATH)}
                  className="font-semibold whitespace-nowrap text-on-navy underline decoration-navy-line underline-offset-4 hover:decoration-accent"
                >
                  Sources and FAQ
                </a>
              </p>
              <nav aria-label="Certificate" className="-mx-4 mt-4 flex overflow-x-auto px-4 sm:mx-0 sm:mt-5 sm:px-0">
                {STATES.map((s) => (
                  <a
                    key={s.key}
                    href={s.path}
                    onClick={go(s.path)}
                    aria-current={s === state ? 'page' : undefined}
                    className={`rounded-t-sm px-3.5 pt-3 pb-3.5 text-sm font-semibold whitespace-nowrap transition-colors duration-150 sm:px-4 ${
                      s === state ? 'bg-paper text-navy' : 'text-on-navy-2 hover:text-on-navy'
                    }`}
                  >
                    {s.region} <span className="ml-1 text-xs font-normal opacity-75">{s.certificate}</span>
                  </a>
                ))}
              </nav>
            </div>
          </div>

          <div id="calculator" className={`${wrap} last:pb-12 sm:last:pb-14`}>
            {state.key === 'nsw' && <HscCalculator />}
            {state.key === 'vic' && <VceCalculator />}
            {state.key === 'qld' && <QceCalculator />}
            {state.key === 'sace' && <SaceCalculator rows={saceRows} setRows={setSaceRows} shareUrl={shareSace} />}
            {state.key === 'wa' && <WaceCalculator />}
            {state.key === 'tas' && <TceCalculator />}
            {state.key === 'act' && <ActCalculator />}
            {!state.live && <NotYet state={state} />}
          </div>

          {state.live && <Explained state={state.key} />}
          {state.key === 'nsw' && <HscScaling />}
          {state.key === 'vic' && <VceScaling />}
          {state.key === 'qld' && <QceScaling />}
          {state.key === 'wa' && <WaceScaling />}
          {state.key === 'tas' && <TceScaling />}
          {state.key === 'sace' && <SaceGrades rows={saceRows} />}
          {state.key === 'sace' && (
            <Section
              id="estimates"
              wash
              title="SACE scaling, estimated from statements"
              intro="Statement-based estimates would be separate from official SATAC data."
            >
              <p className="mt-6 max-w-[640px] rounded-sm border border-dashed border-line bg-paper px-4 py-6 text-ink-2">
                Statement submissions are unavailable. There are no student-contributed scaling curves to show.
              </p>
            </Section>
          )}
          {state.key === 'nsw' && <HonourRoll />}
        </main>
      )}

      <SiteFooter
        tone="navy"
        onSources={go(SOURCES_PATH)}
        note="Free independent ATAR tools. Not affiliated with NESA, UAC, VCAA, VTAC, QCAA, QTAC, the SACE Board, SATAC, SCSA, TISC, TASC or the ACT Board of Senior Secondary Studies."
      />
    </>
  );
}

/** "Tools / ATAR calculator", plus the current page below it when there is one. */
function Breadcrumb({ current }: { current?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="text-xs text-on-navy-2">
      <ol className="flex flex-wrap items-center gap-1.5">
        <li>Tools</li>
        <li aria-hidden>/</li>
        {current ? (
          <>
            <li>
              <a href={ATAR_BASE} className="underline underline-offset-4 hover:text-on-navy">
                ATAR calculator
              </a>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-on-navy">
              {current}
            </li>
          </>
        ) : (
          <li aria-current="page" className="text-on-navy">
            ATAR calculator
          </li>
        )}
      </ol>
    </nav>
  );
}

function NotYet({ state }: { state: StateInfo }) {
  return (
    <div className="rounded-b-sm border border-t-0 border-line bg-paper p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold">The {state.certificate} calculator is not built yet</h2>
      <p className="mt-2 max-w-[640px] text-ink-2">
        {state.note} Every other state’s calculator is live; choose one above, or see what each state publishes below.
      </p>
    </div>
  );
}

function Privacy() {
  return (
    <Section id="privacy" title="Privacy">
      <div className="mt-4 max-w-[680px] text-ink-2">
        <p>
          You do not need an account. Your browser can remember your entries, grades and school choice.
          Some calculators also put entries in the page address as you edit. Anyone with the link can read them.
          Opening or reloading it sends the address to our website host.
        </p>
        <p className="mt-3">
          We use your approximate state from your IP address or time zone to suggest a calculator.
          Check the details in your result before you share a link.
        </p>
        <p className="mt-3">
          The full <a href="/privacy/" className="underline underline-offset-4">Privacy Policy</a> and{' '}
          <a href="/terms/" className="underline underline-offset-4">Terms of Use</a> also apply.
        </p>
      </div>
    </Section>
  );
}

function Contact() {
  return (
    <Section id="contact" wash title="Contact">
      <p className="mt-4 max-w-[680px] text-ink-2">
        Questions or corrections? Email{' '}
        <a href="mailto:hello@stemina.com.au" className="font-semibold text-ink underline underline-offset-4">
          hello@stemina.com.au
        </a>
        . For online practice, go to{' '}
        <a href={APP_URL} className="font-semibold text-ink underline underline-offset-4">
          play.stemina.com.au
        </a>
        .
      </p>
    </Section>
  );
}
