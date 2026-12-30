// Buttons with a moment of motion, each named for what it is for. All are real <button>s: Enter, Space, focus and screen
// readers work as usual, the motion never delays the action, and with reduced motion they show the end state at once.
// The drawn ones paint their whole object and its place from a scene in ../../motion/buttons.ts; the real button lies
// over the drawn one only (`look.hit`), so the board around it never takes a press. AnswerButton and StartButton are our
// Button (buttonClass). The web's SendButton, CopyButton and ThemeButton live in ../ActionButtons.tsx.
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from 'react';
import { cx } from '../cx';
import { buttonClass } from '../Button';
import { addTick, answerRays, balloon, blackhole, BEAD_Y, BEADS, charge, claim, clipboard, daynight, exporter, mercury, shred, slam, spot, ticket, type Box, type ButtonLook } from '../../motion/buttons';
import { useFrames, useOnce, useSpring } from '../../motion/hooks';
import { SceneView, useStill, type FrameProps } from './Scene';
import { play } from './sound';

type Native = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { 'data-track'?: string };
export const plain = 'cursor-pointer select-none touch-manipulation border-0 bg-transparent p-0 outline-offset-4 outline-brand-ink focus-visible:outline-3 disabled:cursor-not-allowed';
/** The board a drawn button sits on: it takes no press itself. */
export const board = 'relative mx-auto block w-fit max-w-full flex-none select-none';
export const art = 'pointer-events-none mx-auto block h-auto max-w-full';

/** The pressed spring for a drawn button, from pointer and keys. */
export function usePressed(still: boolean) {
  const [held, setHeld] = useState(false);
  const press = useSpring(held ? 1 : 0, still, { stiffness: 700, damping: 30 });
  const on = (e: PointerEvent) => { if (!e.button) setHeld(true); };
  const off = () => setHeld(false);
  const key = (down: boolean) => (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') setHeld(down); };
  return { v: press.v, held, events: { onPointerDown: on, onPointerUp: off, onPointerLeave: off, onPointerCancel: off, onKeyDown: key(true), onKeyUp: key(false), onBlur: off } };
}

/** A scene with a real button over the drawn one. `label` is what it says, for screen readers too; `hit` moves the
 *  button with a drawing that moves; `near` hears the pointer anywhere over the board. */
export function Drawn({ look, frame, label, playing, hit = look.hit, near, className, children, ...rest }: Native & {
  look: ButtonLook; frame: FrameProps; label: string; playing?: boolean; hit?: Box; near?: (e: PointerEvent<HTMLDivElement>) => void; children?: ReactNode;
}) {
  return (
    <div className={board} onPointerMove={near}>
      <SceneView scene={look} frame={{ text: label, ...frame }} playing={playing} className={art} />
      <button type="button" {...rest} className={cx(plain, look.pill ? 'rounded-pill' : 'rounded-16', className)} style={spot(hit, look)}>
        <span className="sr-only">{label}</span>
        {children}
      </button>
    </div>
  );
}

const SLAM: Keyframe[] = [
  { transform: 'translateY(-26px) rotate(-2deg)' },
  { transform: 'translateY(5px) scale(1.03, .9)', offset: 0.35 },
  { transform: 'translateY(-5px)', offset: 0.6 },
  { transform: 'none' },
];
const SHAKE: Keyframe[] = [{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }];

/** The answer's Check button, drawn as the primary Button. When `state` turns correct, also on mount with the answer
 *  already known, it slams down from above, squashes, turns green and throws short rays; wrong gives a small shake in the
 *  weak colour. The words can change in the same render ("Next question"); pressing is never blocked. */
export function AnswerButton({ state = 'idle', ref, size = 'lg', busy, className, children, onClick, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'ref'> & {
  state?: 'idle' | 'correct' | 'wrong'; ref?: Ref<HTMLButtonElement>; size?: 'lg' | 'md' | 'sm'; busy?: boolean; 'data-track'?: string;
}) {
  const still = useStill();
  const own = useRef<HTMLButtonElement | null>(null);
  const [shot, setShot] = useState(0);
  useEffect(() => {
    const el = own.current;
    if (state === 'idle' || !el) return;
    if (state === 'correct') setShot((n) => n + 1);
    if (still) return;
    // The Web Animations API composes over the button's own press transition and never touches layout.
    const a = el.animate(state === 'correct' ? SLAM : SHAKE, { duration: state === 'correct' ? 500 : 340, easing: 'ease-out' });
    return () => a.cancel();
  }, [state, still]);
  const rays = useOnce(shot || null, 560, still);
  const setRef = (el: HTMLButtonElement | null) => {
    own.current = el;
    if (typeof ref === 'function') ref(el);
    else if (ref) ref.current = el;
  };
  const tone = state === 'correct' ? 'success' : state === 'wrong' ? 'weak' : 'brand';
  return (
    <button type="button" {...rest} ref={setRef} aria-busy={busy || undefined} aria-disabled={busy || rest['aria-disabled']}
      onClick={busy ? (e) => e.preventDefault() : onClick} className={buttonClass('primary', size, cx('relative', className), tone)}>
      {busy && <span aria-hidden className="size-5 animate-spin rounded-pill border-2 border-current border-t-transparent" />}
      {children}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0"><SceneView scene={answerRays} frame={{ v: rays }} className="block" /></span>
    </button>
  );
}

/** Press and hold to fill it; when full it lands and calls `onDone`. Holding Space or Enter works the same; a screen
 *  reader's press (a click with no pointer or key behind it) completes it at once. Pass `done` once it has. `look`:
 *  `buttons.charge` (default), `buttons.launch` or `buttons.ring`. */
export function HoldButton({ label, done, onDone, look = charge, ms = 900, className, ...rest }: Native & {
  label: string; done: boolean; onDone: () => void; look?: ButtonLook; ms?: number;
}) {
  const still = useStill();
  const [held, setHeld] = useState(false);
  const [p, setP] = useState(0);
  useFrames(held && !done, (dt) => setP((q) => Math.min(1, q + (dt * 1000) / ms)));
  useEffect(() => {
    if (p < 1 || done) return;
    setHeld(false);
    setP(0);
    play(look.sound);
    onDone();
  }, [p, done, onDone, look]);
  const fill = useSpring(held ? p : 0, still || held, { stiffness: 260, damping: 24 });
  const land = useOnce(done || null, look.ms ?? 600, still);
  const release = () => { setHeld(false); setP(0); };
  const keys = (down: boolean) => (e: KeyboardEvent) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (down && !e.repeat && !done) setHeld(true);
    if (!down) release();
  };
  return (
    <Drawn {...rest} look={look} label={label} playing={held || (done && land < 1)} frame={{ v: done ? 1 : fill.v, v2: land, press: held ? 1 : 0 }}
      onPointerDown={(e: PointerEvent) => { if (!done && e.button === 0) setHeld(true); }} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
      onKeyDown={keys(true)} onKeyUp={keys(false)} onBlur={release} onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail === 0 && !done) { play(look.sound); onDone(); } }} className={cx('touch-none', className)} />
  );
}

/** Tap it `taps` times: the balloon swells each time, then pops into confetti and calls `onDone`. Pass `done` once it has;
 *  `doneLabel` is shown after. For cheering a friend. */
export function CheerButton({ label, doneLabel, done, onDone, taps = 3, className, ...rest }: Native & {
  label: string; doneLabel: string; done: boolean; onDone: () => void; taps?: number;
}) {
  const still = useStill();
  const press = usePressed(still);
  const [n, setN] = useState(0);
  const full = useSpring(done ? 1 : n / taps, still, { stiffness: 380, damping: 11 });
  const pop = useOnce(done || null, balloon.ms ?? 1000, still);
  useEffect(() => { if (!done) setN(0); }, [done]);
  return (
    <Drawn {...rest} {...press.events} look={balloon} label={done ? doneLabel : label} frame={{ v: full.v, v2: done ? Math.max(pop, 0.001) : 0, press: press.v }}
      onClick={() => { if (done) return; if (n + 1 >= taps) { play(balloon.sound); onDone(); } else { play('spring'); setN(n + 1); } }} className={className} />
  );
}

type OneShotProps = Native & { label: string; doneLabel: string; done: boolean };
/** A button whose drawing plays once when `done` turns on (call your action in `onClick`, then pass `done`), and whose
 *  words turn to `doneLabel` from `swap` on. `text` draws other words than the label, such as a code. */
function OneShot({ look, swap, label, doneLabel, done, onClick, text, className, ...rest }: OneShotProps & { look: ButtonLook; swap: number; text?: string }) {
  const still = useStill();
  const press = usePressed(still);
  const k = useOnce(done || null, look.ms ?? 1000, still);
  const words = done && k >= swap ? doneLabel : label;
  return <Drawn {...rest} {...press.events} look={look} label={words} playing={done && k < 1} frame={{ v: done ? Math.max(k, 0.001) : 0, press: press.v, text: text ?? words }}
    onClick={done ? undefined : (e) => { play(look.sound); onClick?.(e); }} className={className} />;
}
/** Deletes at once: the draft is pulled into the shredder and falls out as a pile of strips. */
export const DeleteButton = (p: OneShotProps) => <OneShot {...p} look={shred} swap={0.85} />;
/** Clears at once: a black hole swallows the button and it comes back as `doneLabel`. For clearing a list or a history. */
export const ClearButton = (p: OneShotProps) => <OneShot {...p} look={blackhole} swap={0.8} />;
/** Joins at once: the ticket's stub tears off and the rest is stamped. For joining a battle or an event. */
export const JoinButton = (p: OneShotProps) => <OneShot {...p} look={ticket} swap={0.45} />;
/** Confirms at once: the hard key jumps, slams down and flips over to green. */
export const SlamButton = (p: OneShotProps) => <OneShot {...p} look={slam} swap={0.23} />;
/** Starts an export: the key sinks, a bar runs through it and the arrow turns into a tick. */
export const ExportButton = (p: OneShotProps) => <OneShot {...p} look={exporter} swap={0.72} />;
/** Copies `code` (do it in `onClick`, then pass `done`): the code is selected and a copy of the paper lifts off. */
export const ClipboardButton = ({ code, ...p }: OneShotProps & { code: string }) => <OneShot {...p} look={clipboard} swap={0.5} text={code} />;

/** A toggle: "Add" with a plus that turns into a tick as coloured blocks crash in. For adding to a plan or a list. */
export function AddButton({ label, added, onChange, className, ...rest }: Omit<Native, 'onChange'> & {
  label: string; added: boolean; onChange: (added: boolean) => void;
}) {
  const still = useStill();
  const press = usePressed(still);
  const v = useSpring(added ? 1 : 0, still, { stiffness: 110, damping: 13 });
  return <Drawn {...rest} {...press.events} aria-pressed={added} look={addTick} label={label} frame={{ v: v.v, press: press.v }}
    onClick={() => { play(addTick.sound); onChange(!added); }} className={className} />;
}

/** A share button that pulls apart into three beads, each its own button: copy link, copy text, save. Picking one lights
 *  it and the pill shows the choice; Escape closes it. */
export function ShareButton({ label, options, onPick, className }: {
  label: string; options: [string, string, string]; onPick: (i: 0 | 1 | 2) => void; className?: string;
}) {
  const still = useStill();
  const press = usePressed(still);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<{ i: number; at: number } | null>(null);
  const first = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const v = useSpring(open ? 1 : 0, still, { stiffness: 80, damping: 9 });
  const light = useOnce(pick?.at ?? null, 900, still);
  // Focus goes into the beads when they open and back to the pill when they close.
  useEffect(() => {
    if (open) first.current?.focus();
    else if (wasOpen.current) main.current?.focus();
    wasOpen.current = open;
  }, [open]);
  const text = pick && !open ? options[pick.i] : label;
  return (
    <div className={cx(board, className)} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
      <SceneView scene={mercury} frame={{ v: v.v, press: press.v, text, n: pick ? pick.i + 1 : 0, v2: light }} className={art} />
      {!open && <button ref={main} type="button" {...press.events} aria-expanded={false} onClick={() => { play(mercury.sound); setOpen(true); }} className={cx(plain, 'rounded-pill')} style={spot(mercury.hit, mercury)}><span className="sr-only">{text}</span></button>}
      {open && options.map((o, i) => (
        <button key={o} ref={i ? undefined : first} type="button" aria-label={o} onClick={() => { play('pop'); onPick(i as 0 | 1 | 2); setPick({ i, at: Date.now() });
          // The picked bead lights for a moment before the beads run back together.
          window.setTimeout(() => setOpen(false), still ? 0 : 450); }}
          className={cx(plain, 'rounded-pill')} style={spot([BEADS[i] - 28, BEAD_Y - 28, 56, 56], mercury)} />
      ))}
    </div>
  );
}

/** Switches between night and day: day opens out from the moon in a ring of light. `label` says what it switches to. */
export function DayNightButton({ dark, label, onClick, className, ...rest }: Native & { dark: boolean; label: string }) {
  const still = useStill();
  const press = usePressed(still);
  const v = useSpring(dark ? 0 : 1, still, { stiffness: 40, damping: 12 });
  return <Drawn {...rest} {...press.events} look={daynight} label={label} frame={{ v: v.v, press: press.v }} onClick={(e) => { play(daynight.sound); onClick?.(e); }} className={className} />;
}

/** The screen's main call to action. A mouse near it pulls the face, and the words a little further, towards the
 *  pointer; it springs back when the pointer leaves. Touch and keyboard see our plain primary Button. */
export function StartButton({ className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { 'data-track'?: string }) {
  const still = useStill();
  const [to, setTo] = useState({ x: 0, y: 0 });
  const x = useSpring(to.x, still, { stiffness: 260, damping: 13 });
  const y = useSpring(to.y, still, { stiffness: 260, damping: 13 });
  const pull = (e: PointerEvent<HTMLSpanElement>) => {
    if (e.pointerType !== 'mouse' || still) return;
    const r = e.currentTarget.getBoundingClientRect();
    const k = (n: number) => Math.max(-1, Math.min(1, n));
    setTo({ x: k((e.clientX - r.left - r.width / 2) / (r.width / 2)) * 12, y: k((e.clientY - r.top - r.height / 2) / (r.height / 2)) * 8 });
  };
  return (
    // The span reaches 24px past the button so the pull starts before the pointer arrives.
    <span onPointerMove={pull} onPointerLeave={() => setTo({ x: 0, y: 0 })} className="-m-6 inline-block p-6">
      <button type="button" {...rest} className={buttonClass('primary', 'lg', className)} style={{ transform: `translate(${x.v}px, ${y.v}px)` }}>
        <span className="inline-flex items-center gap-2" style={{ transform: `translate(${x.v * 0.5}px, ${y.v * 0.5}px)` }}>{children}</span>
      </button>
    </span>
  );
}

/** Where ClaimButton sits after each dodge, as parts of its reach: away, back across, then it lets itself be caught. */
const HOPS = [0, -1, 1, 0.55];
/** A reward to claim that teases: it hops aside from the first three mouse approaches or taps, then lets itself be
 *  caught; pressed, it turns green with a sweep of light (pass `done`). Never dodges keyboard, screen readers or reduced
 *  motion. */
export function ClaimButton({ label, done, onClick, className, ...rest }: Native & { label: string; done: boolean }) {
  const still = useStill();
  const press = usePressed(still);
  const [n, setN] = useState(0);
  const x = useSpring(HOPS[n], still, { stiffness: 300, damping: 16 });
  const caught = useSpring(done ? 1 : 0, still, { stiffness: 380, damping: 18 });
  const wipe = useOnce(done || null, 700, still);
  useEffect(() => { if (!done) setN(0); }, [done]);
  const dodge = () => { if (!still && n < 3 && !done) { play('whoosh'); setN(n + 1); } };
  const [hx, hy, hw, hh] = claim.hit;
  return <Drawn {...rest} {...press.events} look={claim} label={label} frame={{ v: x.v, vel: x.vel, n: caught.v, v2: wipe, press: press.v }}
    hit={[hx + x.v * 55, hy, hw, hh]} className={className}
    near={(e) => {
      // A mouse that comes within reach of the pill, anywhere over the board, sends it away.
      if (e.pointerType !== 'mouse') return;
      const r = e.currentTarget.getBoundingClientRect();
      const s = r.width / claim.w;
      if (Math.abs(e.clientX - r.left - (claim.w / 2 + HOPS[n] * 55) * s) < 110 * s && Math.abs(e.clientY - r.top - (claim.h / 2) * s) < 50 * s) dodge();
    }}
    onPointerDown={(e) => { if (e.pointerType === 'touch' && n < 3) dodge(); else press.events.onPointerDown(e); }}
    onClick={(e) => { if (done || (e.detail && n < 3 && !still)) return; play(claim.sound); onClick?.(e); }} />;
}
