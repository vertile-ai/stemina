// First screen: the chat box is the way in. Asking anything here opens the app's sign-in page with the question in
// the URL fragment; the app sends it to Mina after sign-in (apps/web/src/lib/ask.ts).
import { ArrowUp, BookOpen } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { lessonCount } from '../learn/counts';
import { pendingPreview } from '../Skins';
import { HeroBackdrop } from './HeroBackdrop';
import { PLAY_URL, eyebrow, num, wrap } from './ui';

const STATS: [n: string, label: string][] = [
  [String(lessonCount()), 'lessons'],
  ['4', 'questions'],
  ['4', 'subjects'],
  ['7', 'ranks'],
];
// Keep the six starters short enough for three columns on a phone.
const EXAMPLES = [
  'Quiz me on Pythagoras',
  'Explain gravity',
  'What is an atom?',
  'How do cells divide?',
  'Solve 2x + 5 = 13',
  'How do we hear?',
];

export function Hero() {
  return (
    <section className="home-hero relative isolate">
      <div className={`${wrap} flex flex-col items-center gap-3 pt-14 pb-6 text-center tablet:gap-4 wide:min-h-[calc(100dvh-158px)] wide:justify-center wide:pt-6`}>
        <span className={`hidden tablet:inline ${eyebrow}`}>Free · Years 7–12 · No ads</span>
        <h1 className={`${num} text-40 leading-[1.02] font-bold tablet:text-56`}>
          Play to learn. <span className="hidden text-brand-ink tablet:block">Learn via play.</span>
        </h1>
        <AskBox />
        <dl className="grid w-full max-w-[440px] grid-cols-4 items-start gap-y-2 tablet:w-auto tablet:max-w-none tablet:grid-cols-[repeat(5,auto)] tablet:gap-x-6 desk:gap-x-10">
          <div className="col-span-4 flex flex-row-reverse items-center justify-center gap-2 tablet:col-span-1 tablet:flex-col-reverse tablet:gap-0.5">
            <dt className="text-sm text-ink-2">Enrolled students</dt>
            <EnrolledStudents />
          </div>
          {STATS.map(([n, label]) => (
            <div key={label} className="flex flex-col-reverse gap-0.5">
              <dt className="text-xs text-balance text-muted tablet:text-sm">{label}</dt>
              <dd className={`${num} text-lg font-bold tablet:text-xl`}>{n}</dd>
            </div>
          ))}
        </dl>
        <a href="/tools/topics" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink-2 hover:text-ink">
          <BookOpen aria-hidden size={18} />
          Browse topics
        </a>
      </div>
    </section>
  );
}

type EnrolmentTick = {
  total: string;
  value: string;
  previous?: string;
  duration?: number;
  advance?: () => void;
};

function EnrolledStudents() {
  const countRef = useRef<HTMLElement>(null);
  const [tick, setTick] = useState<EnrolmentTick>();
  useEffect(() => {
    const node = countRef.current!;
    const request = new AbortController();
    let observer: IntersectionObserver | undefined;
    let timer: number;

    async function load() {
      const response = await fetch('/api/enrolment', { credentials: 'omit', signal: request.signal });
      if (!response.ok) return;
      const { atMidnight, total }: { atMidnight: number; total: number } = await response.json();
      if (request.signal.aborted) return;
      const end = total.toLocaleString('en-AU');
      const growth = total - atMidnight;
      const reduced = matchMedia('(prefers-reduced-motion: reduce)');
      const settled = { total: end, value: end };
      if (growth <= 0 || reduced.matches) {
        setTick(settled);
        return;
      }

      // Align by place value so a new thousands separator doesn't move the other wheels.
      let value = atMidnight.toLocaleString('en-AU').padStart(end.length);
      setTick({ total: end, value });
      const steps = Math.min(growth, 12);
      let step = 0;
      function roll() {
        if (step === steps || reduced.matches) {
          setTick(settled);
          return;
        }
        const previous = value;
        const duration = Math.round(480 / Math.sqrt(steps - step));
        step++;
        // Keep busy days short and slow down to a single-student tick at the end.
        const next = step === steps ? total : atMidnight + Math.floor((growth - 1) * step / (steps - 1));
        value = next.toLocaleString('en-AU').padStart(end.length);
        setTick({ total: end, value, previous, duration, advance: roll });
      }

      // A saved preview can push the number below the fold. Start once in the final layout.
      await pendingPreview;
      if (request.signal.aborted) return;
      observer = new IntersectionObserver(([entry]) => {
        if (entry.intersectionRatio < 0.75) return;
        observer?.disconnect();
        timer = window.setTimeout(roll, 250);
      }, { threshold: 0.75 });
      observer.observe(node);
    }
    void load().catch(() => {}); // Keep the placeholder if Play is unavailable.
    return () => {
      request.abort();
      observer?.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  // A carry turns several wheels together. Only one of them advances the clock.
  const digits = Array.from(tick?.value ?? '');
  const firstChange = digits.findIndex((digit, i) => digit !== tick?.previous?.[i]);
  return (
    <dd ref={countRef} className={`${num} text-xl font-bold text-brand-ink tabular-nums`} aria-label={tick?.total}>
      <span className="enrolment-wheels" aria-hidden="true">
        {tick ? digits.map((digit, i) => {
          const before = tick.previous?.[i];
          return (
            <span key={`${i}-${digit}`} className={tick.total[i] === ',' ? 'w-[0.32em]' : 'w-[1ch]'}
              data-previous={before !== digit ? before : undefined}
              onAnimationEnd={i === firstChange ? tick.advance : undefined}
              style={tick.duration ? { animationDuration: `${tick.duration}ms` } : undefined}>
              {digit}
            </span>
          );
        }) : '—'}
      </span>
    </dd>
  );
}

function AskBox() {
  const [text, setText] = useState('');
  const ready = !!text.trim();
  const ask = () => {
    if (ready) window.location.assign(`${PLAY_URL}/sign-in#ask=${encodeURIComponent(text.trim())}`);
  };
  return (
    <div className="flex w-full max-w-[720px] flex-col gap-3">
      <form
        onSubmit={e => {
          e.preventDefault();
          ask();
        }}
        className="flex items-center gap-2 rounded-16 border-2 border-line-strong bg-surface p-3 text-left shadow-card focus-within:border-brand-ink tablet:flex-col tablet:items-stretch tablet:p-4"
      >
        <textarea
          aria-label="Ask Mina"
          rows={2}
          maxLength={500}
          placeholder="Ask anything about your study"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              ask();
            }
          }}
          className="max-h-36 w-full min-w-0 field-sizing-content resize-none bg-transparent px-1 text-base leading-normal text-ink placeholder:text-muted focus-visible:outline-none max-[350px]:placeholder:text-sm tablet:field-sizing-fixed tablet:text-18"
        />
        <div className="flex shrink-0 items-center justify-end gap-2">
          <button
            type="submit"
            aria-label="Send to Mina"
            title="Send to Mina"
            disabled={!ready}
            className={`flex size-11 items-center justify-center rounded-pill ${ready ? 'cursor-pointer bg-brand text-on-brand' : 'bg-track text-muted'}`}
          >
            <ArrowUp aria-hidden size={22} />
          </button>
        </div>
      </form>
      <div className="grid auto-rows-fr grid-cols-3 gap-2">
        {EXAMPLES.map(q => (
          <button
            key={q}
            type="button"
            onClick={() => setText(q)}
            className="min-h-11 cursor-pointer rounded-12 border border-line bg-bg px-1 py-1.5 text-13 leading-tight text-balance text-ink-2 hover:border-brand-ink hover:text-ink tablet:rounded-pill tablet:px-3 tablet:text-sm"
          >
            {q}
          </button>
        ))}
      </div>
      {/* On tablet widths the scene is in the flow, so it follows the starters. */}
      <HeroBackdrop />
    </div>
  );
}
