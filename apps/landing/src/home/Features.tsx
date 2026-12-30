// The feature sections: one concept, one slogan each. The faces are the companions (the app's collectable
// characters).
import { Atom, BookOpen, Brain, Calculator, ChevronLeft, ChevronRight, Circle, CircleCheck, Lock, Send, SlidersHorizontal, Smile, Zap, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { COMPANIONS } from '@app/shared';
import type { ChampionPose } from '../../../../design/shared/champions';
import { Champion } from '../Champion';
import { useSiteSkin } from '../Skins';
import { lessonCount } from '../learn/counts';
import { ATAR_BASE } from '../states';
import { ASSETS, PLAY_URL, big, brandButton, card, eyebrow, lineButton, hud, num, wrap } from './ui';

function Feature(props: { id: string; flip?: boolean; art?: { id: string; pose: ChampionPose }; eyebrow: string; title: string; copy: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section
      id={props.id}
      className={`${wrap} grid grid-cols-1 items-center gap-7 border-t border-track py-12 wide:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] wide:gap-16 wide:py-18`}
    >
      <div className={`flex min-w-0 flex-col gap-3.5 ${props.flip ? 'wide:order-2' : ''}`}>
        {props.art && <Champion {...props.art} size={180} className="mb-1 -ml-3 block size-30 object-contain tablet:size-45" />}
        <span className={eyebrow}>{props.eyebrow}</span>
        <h2 className={`${num} text-2xl leading-[1.04] font-bold tablet:text-3xl`}>{props.title}</h2>
        <p className="max-w-[460px] text-19 leading-normal text-ink-2">{props.copy}</p>
        {props.extra}
      </div>
      {props.children}
    </section>
  );
}

const userBubble = 'max-w-[85%] self-end rounded-12 rounded-br-4 bg-brand px-4 py-3 text-base leading-[1.4] font-semibold text-on-brand';

export function Ask() {
  return (
    <Feature
      id="ask"
      art={{ id: 'platypus', pose: 'ready' }}
      eyebrow="Ask Mina · Any time"
      title="Stuck? Ask Mina."
      copy="Ask the moment you get stuck. Mina sees the step you are on and answers that, not the whole chapter."
    >
      <div className="flex flex-col gap-3.5 rounded-16 border-2 border-brand bg-selected p-6">
        <div role="img" aria-label="Example chat" className="flex flex-col gap-3">
          <span className={userBubble}>
            Why did my K<sub>c</sub> come out as 0.52?
          </span>
          <span className="flex max-w-[92%] items-end gap-2.5">
            <Champion id="platypus" pose="portrait" size={44} className="size-11 flex-none" />
            <span className="rounded-12 rounded-bl-4 bg-bg px-4 py-3 text-base leading-normal text-ink">
              You put moles in the expression. Divide each by the 2.0 L first, then try the powers again.
            </span>
          </span>
          <span className={userBubble}>2.1. Got it.</span>
        </div>
        <label className="flex min-h-14 items-center gap-2.5 rounded-12 border border-line-strong bg-bg pr-2 pl-4">
          <input type="text" placeholder="Ask Mina" aria-label="Ask Mina" className="min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-muted" />
          <span className={`${hud} flex-none text-sm text-streak`}>Any time</span>
          <a href={PLAY_URL} aria-label="Ask Mina" title="Ask Mina" className={`${brandButton} min-h-10 px-3`}>
            <Send aria-hidden size={22} />
          </a>
        </label>
      </div>
    </Feature>
  );
}

const QUESTS = ['Finish a lesson', 'Answer 10 questions', 'Play an Arena match'];
const COMPLETED = 2;

export function DailyQuests() {
  return (
    <Feature
      id="quests"
      flip
      art={{ id: 'kookaburra', pose: 'finish' }}
      eyebrow="Daily quests"
      title="Learn more. Ask more."
      copy="Finish a lesson, practise a skill or play an Arena match. The more you do each day, the more questions you can ask Mina."
    >
      <div className={`${card} flex flex-col gap-4 p-5 tablet:p-7`}>
        <div className="flex items-center justify-between gap-3">
          <span className={`${num} text-18 font-bold`}>Today’s quests</span>
          <span className={`${num} text-2xl font-bold tabular-nums text-streak`}>{COMPLETED}/{QUESTS.length}<span className="sr-only"> complete</span></span>
        </div>
        <div aria-hidden className="flex gap-2">
          {QUESTS.map((name, i) => (
            <span key={name} className={`h-2 flex-1 rounded-pill ${i < COMPLETED ? 'bg-success' : 'bg-track'}`} />
          ))}
        </div>
        <ul className="flex flex-col">
          {QUESTS.map((name, i) => {
            const done = i < COMPLETED;
            const Icon = done ? CircleCheck : Circle;
            return (
              <li key={name} className="flex min-h-13 items-center gap-3 border-t border-track text-base">
                <Icon aria-hidden size={22} className={`flex-none ${done ? 'text-success' : 'text-muted'}`} />
                <span>{name}<span className="sr-only">{done ? ' (complete)' : ' (open)'}</span></span>
              </li>
            );
          })}
        </ul>
      </div>
    </Feature>
  );
}

const PERKS: [Icon: LucideIcon, name: string, text: string][] = [
  [Brain, 'Learns how you learn.', 'It picks up your weak spots and recent slips.'],
  [Zap, 'Level up faster.', 'Each champion you unlock boosts your progress.'],
  [Smile, 'Choose Mina’s look.', 'Dress Mina as any champion you unlock.'],
  [SlidersHorizontal, 'Set how Mina helps.', 'Strict, patient or straight to the answer.'],
];

function ChampionCarousel() {
  const [at, setAt] = useState(0);
  const count = COMPANIONS.length;
  const go = (i: number) => setAt((i + count) % count);
  const current = COMPANIONS[at];
  return (
    <div role="region" aria-roledescription="carousel" aria-label="Champions" className={`${card} flex flex-col gap-4 p-4 sm:p-6`}>
      <div className="mx-auto aspect-square w-full max-w-90">
        <div key={current.id} role="group" aria-roledescription="slide" aria-label={`${current.name}, ${at + 1} of ${count}`}>
          <Champion id={current.id} size={360} className="block size-full object-contain" />
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => go(at - 1)} aria-label="Previous champion" title="Previous champion" className={`${lineButton} size-11`}>
          <ChevronLeft aria-hidden size={22} />
        </button>
        <p aria-live="polite" className={`${num} text-2xl font-bold`}>{current.name}</p>
        <button type="button" onClick={() => go(at + 1)} aria-label="Next champion" title="Next champion" className={`${lineButton} size-11`}>
          <ChevronRight aria-hidden size={22} />
        </button>
      </div>
      <ul aria-label="Choose a champion" className="grid grid-cols-6 gap-1.5 sm:gap-2">
        {COMPANIONS.map(({ id, name }, i) => (
          <li key={id}>
            <button type="button" onClick={() => go(i)} aria-label={name} title={name} aria-current={i === at || undefined}
              className="block w-full cursor-pointer rounded-10 border-2 border-transparent p-0.5 opacity-60 hover:opacity-100 aria-current:border-brand aria-current:bg-selected aria-current:opacity-100">
              <Champion id={id} size={64} className="block aspect-square h-auto w-full object-contain" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Champions() {
  const skin = useSiteSkin();
  const christmas = skin === 'christmas';
  return (
    <Feature
      id="champions"
      eyebrow={christmas ? 'Aussie Christmas · 12 outfits' : 'Your personal AI · Twelve to collect'}
      title={christmas ? 'Champions on holiday.' : 'Unlock your champions.'}
      copy={christmas
        ? 'See every champion’s summer outfit. Equip Aussie Christmas in Play to dress the champions you’ve earned.'
        : 'Earn them as you learn, then pick your favourite.'}
      extra={
        <ul className="mt-2 flex flex-col gap-3 text-md">
          {PERKS.map(([Icon, name, text]) => (
            <li key={name} className="flex items-center gap-3">
              <Icon aria-hidden size={24} className="flex-none text-streak" />
              <span>
                <strong>{name}</strong> <span className="text-ink-2">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      }
    >
      <ChampionCarousel />
    </Feature>
  );
}

const BOARD: [pos: string, tier: string, name: string, place: string, lp: string][] = [
  ['1', 'challenger', 'noble_gas', 'Adelaide', '1284 LP'],
  ['2', 'challenger', 'avogadro_ace', 'Adelaide', '1190 LP'],
  ['3', 'master', 'redoxrex', 'Mount Gambier', '642 LP'],
  ['4', 'diamond', 'quarkqueen', 'Sydney', '88 LP'],
  ['5', 'diamond', 'ionic_ivy', 'Whyalla', '31 LP'],
  ['?', 'bronze', 'You', 'Play 5 matches to place', ''],
];

export function Compete() {
  return (
    <Feature
      id="game"
      flip
      eyebrow="Arena · Five-question duels"
      title="Challenge a friend or play ranked."
      copy="Five questions, twenty seconds each. Faster answers score more."
    >
      <div className={`${card} flex flex-col gap-2 p-6`}>
        <div aria-hidden className="arena-duel flex items-center justify-center gap-5 pb-3">
          <Champion id="quokka" pose="action" size={120} className="size-30 object-contain" />
          <span className={`${num} text-32 font-bold text-brand-ink`}>VS</span>
          <Champion id="wombat" pose="action" size={120} className="size-30 -scale-x-100 object-contain" />
        </div>
        {BOARD.map(([pos, tier, name, place, lp]) => (
          <div key={name} className={`flex min-h-12 items-center gap-3 rounded-10 px-3 ${name === 'You' ? 'bg-selected' : ''}`}>
            <span className={`${num} w-8 text-13 text-muted`}>{pos}</span>
            <span className="badge-mount size-7" data-mount={pos === '?' ? undefined : tier}>
              <img src={`${ASSETS}rank-${tier}.png`} alt={pos === '?' ? 'Unranked' : tier} className={pos === '?' ? 'opacity-55 grayscale' : undefined} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-bold">{name}</span>
              <span className="text-xs text-muted">{place}</span>
            </span>
            <span className={`${num} text-13`}>{lp}</span>
          </div>
        ))}
      </div>
    </Feature>
  );
}

// The #1 player in each tier, top tier first. Sample players, not live data.
const TIER_TOPS: [tier: string, name: string, place: string, lp: number][] = [
  ['Challenger', 'noble_gas', 'Adelaide', 1284],
  ['Master', 'redoxrex', 'Mount Gambier', 642],
  ['Diamond', 'quarkqueen', 'Sydney', 97],
  ['Platinum', 'vector_vic', 'Brisbane', 95],
  ['Gold', 'mole_patrol', 'Perth', 99],
  ['Silver', 'sin_city', 'Hobart', 92],
  ['Bronze', 'pi_hard', 'Darwin', 88],
];

export function Rank() {
  return (
    <Feature id="rank" eyebrow="Bronze to Challenger" title="Rank up." copy="Win 21 LP, lose 17. Challenger is the top 200 in each subject.">
      <div className={`${card} flex flex-col gap-1 p-5`}>
        <div className="flex items-center justify-between px-3 pb-2">
          <span className={`${hud} text-sm text-ink-2`}>Top of each rank</span>
          <span className={`${hud} text-sm text-muted`}>LP</span>
        </div>
        <ol aria-label="Number one player in each rank">
          {TIER_TOPS.map(([tier, name, place, lp]) => (
            <li key={tier} className="flex min-h-14 items-center gap-3 rounded-10 px-3 odd:bg-selected">
              <span className="badge-mount size-10 flex-none" data-mount={tier}>
                <img src={`${ASSETS}rank-${tier.toLowerCase()}.png`} alt={tier} />
              </span>
              <span aria-hidden className="hidden w-24 flex-none text-sm font-bold text-ink-2 tablet:block">{tier}</span>
              <span className={`${num} flex-none text-13 text-streak`}>#1</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-bold">{name}</span>
                <span className="truncate text-xs text-muted">{place}</span>
              </span>
              <span className={`${num} flex-none text-13`}>{lp}</span>
            </li>
          ))}
        </ol>
      </div>
    </Feature>
  );
}

// Subject badges (design/shared/assets/badges): a core per subject inside one of five shared frames. The two images
// share a canvas, so the frame simply sits over the core.
const LEVELS = ['Bronze', 'Silver', 'Gold', 'Aether', 'Sovereign'];
const EARNED: [subject: string, name: string, level: number][] = [
  ['maths', 'Maths', 4],
  ['physics', 'Physics', 2],
  ['chemistry', 'Chemistry', 5],
  ['biology', 'Biology', 1],
];

function Badge({ subject, level, className }: { subject: string; level: number; className: string }) {
  return (
    <span aria-hidden className={`badge-mount ${className}`} data-mount={LEVELS[level - 1]}>
      <img src={`${ASSETS}badge-core-${subject}.webp`} alt="" />
      <img src={`${ASSETS}badge-frame-${level}.webp`} alt="" />
    </span>
  );
}

export function Badges() {
  return (
    <Feature
      id="badges"
      flip
      eyebrow="Do activities · Unlock badges"
      title="Level up every subject."
      copy="Lessons, practice and Arena matches all count. Each subject has its own badge, and every badge climbs five levels."
    >
      <div className={`${card} flex flex-col gap-5 p-5`}>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-5 tablet:grid-cols-4">
          {EARNED.map(([subject, name, level]) => (
            <li key={subject} className="flex flex-col items-center gap-1 text-center">
              <Badge subject={subject} level={level} className="size-28" />
              <span className="text-15 font-bold">{name}</span>
              <span className={`${hud} text-sm text-streak`}>
                Lv {level} · {LEVELS[level - 1]}
              </span>
            </li>
          ))}
        </ul>
        <ol aria-label="Badge levels" className="-mx-3 grid grid-cols-5 gap-1 border-t border-track pt-4 tablet:mx-0">
          {LEVELS.map((name, i) => (
            <li key={name} className="flex min-w-0 flex-col items-center gap-1 text-center">
              <Badge subject="maths" level={i + 1} className="w-full max-w-14 tablet:max-w-16" />
              <span className="text-xs font-semibold text-muted">{name}</span>
            </li>
          ))}
        </ol>
      </div>
    </Feature>
  );
}

// Same order as /tools/topics (the areas of packages/content/topics.ts).
const SUBJECTS: [id: string, name: string, area: string][] = [
  ['maths', 'Maths', 'mathematics'],
  ['physics', 'Physics', 'physics'],
  ['chemistry', 'Chemistry', 'chemistry'],
  ['biology', 'Biology', 'biology'],
];

// "Browse topics" opens the Topics index (/tools/topics); each subject opens its area there.
export function Library() {
  return (
    <Feature
      id="learn"
      eyebrow="Topics · Tools · No sign-in"
      title="Completely free. Open to anyone."
      copy="Learn whenever you want. Every lesson and every question, with no account."
      extra={
        <div className="mt-2 flex flex-col gap-3 tablet:flex-row tablet:flex-wrap">
          <a href="/tools/topics" className={`${brandButton} ${big}`}>
            <BookOpen aria-hidden size={22} />
            Browse topics
          </a>
          <a href="/tools/periodic-table" className={`${lineButton} ${big}`}>
            <Atom aria-hidden size={22} />
            Periodic table
          </a>
          <a href={ATAR_BASE} className={`${lineButton} ${big}`}>
            <Calculator aria-hidden size={22} />
            ATAR calculators
          </a>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        {SUBJECTS.map(([id, name, area]) => (
          <a key={id} href={`/tools/topics/${area}`} className={`${card} flex flex-col items-center gap-2 p-5 text-center text-ink`}>
            <img src={`${ASSETS}world-${id}.png`} alt="" width={96} height={96} className="size-24" />
            <span className="text-18 font-bold">{name}</span>
            <span className="text-sm text-muted">{lessonCount(area)} lessons</span>
          </a>
        ))}
      </div>
    </Feature>
  );
}
