// Menus. <RadialMenu>: a round trigger opens a menu drawn by a scene (../../motion/menus.ts), its options real menu items
// laid over the drawing. <Select>: a button and a listbox in plain layout. Both open with the keyboard, move with the
// arrow keys, Home and End, close on Escape or a press outside, and give focus back to the button.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { FIELD, PAD, ring, ROW, rowIn, slide, type MenuLook, type SelectLook } from '../../motion/menus';
import { useOnce, useSpring } from '../../motion/hooks';
import { clamp, part, TICK, type Frame, type Scene } from '../../motion/scene';
import { cx } from '../cx';
import { Icon } from '../Icon';
import { PoseFace, type NavItem } from './NavBar';
import { cssColors, SceneView, useStill } from './Scene';
import { play } from './sound';

/** Closes on a press outside `ref` while `open`. */
function useOutside(open: boolean, ref: RefObject<HTMLElement | null>, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return;
    const down = (e: globalThis.PointerEvent) => { if (!ref.current?.contains(e.target as Node)) latest.current(); };
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
  }, [open, ref]);
}
/** The next index for a list key, or undefined for other keys. */
const step = (key: string, i: number, n: number) =>
  ({ ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: n - 1 } as Record<string, number>)[key];

/** A round plus that opens a few choices ("Add a note, photo, video …"). `look`: `menus.ring` (default), `drop`, `pull`
 *  or `pick`. Picking closes it and calls `onPick`. */
export function RadialMenu<K extends string>({ items, onPick, label, look = ring, className }: {
  items: Omit<NavItem<K>, 'badge'>[]; onPick: (key: K) => void;
  /** The trigger's name ("Add"). */
  label: string; look?: MenuLook; className?: string;
}) {
  const still = useStill();
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const options = useRef<(HTMLButtonElement | null)[]>([]);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const dragging = useRef(false);
  const n = items.length;
  const v = useSpring(open ? 1 : 0, still, { stiffness: 300, damping: 20 });
  const h = useSpring(at / Math.max(1, n - 1), still, { stiffness: 520, damping: 34 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 });
  const f: Frame = { w: look.w, h: look.h, v: v.v, v2: h.v, vel: v.vel, press: press.v, over: 0, t: 0, n, text: '', c: cssColors, still, img: {} };
  const shown = open || v.v > 0.02;

  const live = useRef(open);
  live.current = open;
  const close = (focus = true) => { live.current = false; setOpen(false); if (focus) trigger.current?.focus(); };
  // A drag that ends on an option and the click after it would both pick: only the first counts.
  const choose = (i: number) => { if (!live.current) return; play('click'); close(); onPick(items[i].key); };
  const go = (i: number) => { setAt(i); options.current[i]?.focus(); };
  useOutside(open, box, () => close(false));
  // Focus the first option once the menu is in the page.
  useEffect(() => { if (open) options.current[at]?.focus(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const keys = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(); return; }
    const next = step(e.key, at, n);
    if (next === undefined) return;
    e.preventDefault();
    go((next + n) % n);
  };
  // With `drag`, a press on the open menu moves the highlight to the nearest option, and letting go picks it.
  const nearest = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) * look.w / r.width;
    const y = (e.clientY - r.top) * look.h / r.height;
    let best = 0;
    items.forEach((_, i) => { const p = look.item(f, i); const q = look.item(f, best); if (Math.hypot(p.x - x, p.y - y) < Math.hypot(q.x - x, q.y - y)) best = i; });
    return best;
  };
  return (
    <div ref={box} onKeyDown={keys} className={cx('relative select-none', className)} style={{ width: look.w, height: look.h, flex: 'none', touchAction: look.drag && open ? 'none' : undefined }}
      onPointerDown={(e) => { if (look.drag && open && e.target !== trigger.current) { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); setAt(nearest(e)); } }}
      onPointerMove={(e) => { if (dragging.current) setAt(nearest(e)); }}
      onPointerUp={e => { if (dragging.current) { dragging.current = false; choose(nearest(e)); } }}
      onPointerCancel={() => { dragging.current = false; }}>
      <SceneView scene={look} frame={f} className="block" />
      <div role="menu" aria-label={label} hidden={!shown}>
        {items.map((it, i) => {
          const p = look.item(f, i);
          const hw = p.hw ?? 56;
          const left = (p.bx ?? p.x) - hw / 2;
          return (
            <button key={it.key} ref={(el) => { options.current[i] = el; }} type="button" role="menuitem" tabIndex={i === at ? 0 : -1} aria-label={it.label}
              onClick={() => choose(i)} onPointerEnter={() => open && setAt(i)}
              className="absolute cursor-pointer rounded-12 outline-offset-2 outline-brand-ink focus-visible:outline-3"
              style={{ left, top: p.y - 22, width: hw, height: 44, opacity: p.o, pointerEvents: open ? undefined : 'none' }}>
              <PoseFace pose={{ ...p, y: 22, ly: p.ly === undefined ? undefined : p.ly - p.y + 22 }} item={it} left={left} look={look} />
            </button>
          );
        })}
      </div>
      <button ref={trigger} type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open}
        onClick={() => { if (!open) play('pop'); setAt(0); setOpen(!open); }} onPointerDown={() => setHeld(true)} onPointerUp={() => setHeld(false)} onPointerLeave={() => setHeld(false)}
        onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setAt(0); setOpen(true); } }}
        className="absolute size-14 cursor-pointer rounded-pill outline-offset-2 outline-brand-ink focus-visible:outline-3"
        style={{ left: look.trigger[0] - 28, top: look.trigger[1] - 28 }} />
    </div>
  );
}

export interface SelectOption<K extends string = string> {
  key: K;
  label: string;
  /** A picture, colour swatch or icon node before the name, or a Material Symbols name. */
  icon?: ReactNode;
}

/** A tick drawn in as `k` goes 0 to 1, in the current text colour. */
function Tick({ k }: { k: number }) {
  return (
    <svg aria-hidden viewBox="-10 -10 20 20" className="size-5 flex-none">
      <path d={TICK} fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={22} strokeDashoffset={22 * (1 - k)} />
    </svg>
  );
}

/** One choice from a short list. `look`: `menus.slide` (default), `unfold`, `wipe` or `sink`. The look draws the button
 *  and the open list; the list opens on the side of the button that has room. */
export function Select<K extends string>({ options, value, onChange, label, look = slide, bare, className }: {
  options: SelectOption<K>[]; value: K; onChange: (key: K) => void; label: string; look?: SelectLook;
  /** Hide the label; it stays for screen readers. */
  bare?: boolean; className?: string;
}) {
  const id = useId();
  const still = useStill();
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [held, setHeld] = useState(false);
  const chosen = Math.max(0, options.findIndex((o) => o.key === value));
  const [at, setAt] = useState(chosen);
  const n = options.length;
  const o = useSpring(open ? 1 : 0, still, { stiffness: 420, damping: 30 });
  const mark = useSpring(at, still, { stiffness: 600, damping: 36 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 });
  const wiped = useOnce(look.wipe ? value : null, 420, still);
  const sheet = useMemo<Scene>(() => ({ h: n * ROW + 2 * PAD, draw: look.list }), [n, look]);
  const shown = open || o.v > 0.02;

  const show = () => {
    const r = button.current?.getBoundingClientRect();
    setUp(!!r && r.bottom + n * ROW + 24 > innerHeight && r.top > n * ROW + 24);
    setAt(chosen);
    setOpen(true);
  };
  const close = (focus = true) => { setOpen(false); if (focus) button.current?.focus(); };
  // The wipe is the point of its look, so the list stays open until it has crossed the row; the value changes at once.
  const choose = (i: number) => { play('click'); onChange(options[i].key); if (look.wipe && !still) setTimeout(close, 450); else close(); };
  useOutside(open, box, () => close(false));
  useEffect(() => { if (open) list.current?.focus(); }, [open]);

  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); close(e.key === 'Escape'); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(at); return; }
    const next = step(e.key, at, n);
    if (next === undefined) return;
    e.preventDefault();
    setAt(clamp(next, 0, n - 1));
  };
  const current = options[chosen];
  return (
    <div ref={box} className={cx('relative', className)}>
      <label htmlFor={id} className={cx('mb-1.5 block text-14 text-ink-2', bare && 'sr-only')}>{label}</label>
      <button ref={button} id={id} type="button" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`}
        onClick={() => (open ? close() : show())} onKeyDown={(e) => { if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); show(); } }}
        onPointerDown={() => setHeld(true)} onPointerUp={() => setHeld(false)} onPointerLeave={() => setHeld(false)}
        className="relative flex w-full cursor-pointer items-center gap-3 rounded-12 pr-12 pl-4 text-16 font-bold outline-offset-2 outline-brand-ink focus-visible:outline-3"
        style={{ height: FIELD, color: look.ink.field }}>
        <SceneView scene={look.field} frame={{ v: o.v, press: press.v }} className="pointer-events-none absolute inset-0" />
        <span className="relative">{face(current?.icon)}</span>
        <span className="relative flex-1 truncate text-left">{current?.label}</span>
      </button>
      {shown && (
        <div ref={list} id={`${id}-list`} role="listbox" tabIndex={-1} aria-label={label} aria-activedescendant={`${id}-${at}`} onKeyDown={keys}
          className={cx('absolute inset-x-0 z-10 rounded-16 outline-offset-2 outline-brand-ink focus-visible:outline-3', up ? 'bottom-full mb-2' : 'top-full mt-2')}
          style={{ padding: PAD, opacity: clamp(o.v * 3), transform: `scaleY(${0.7 + 0.3 * o.v})`, transformOrigin: up ? 'bottom' : 'top', pointerEvents: open ? undefined : 'none' }}>
          <SceneView scene={sheet} frame={{ v: o.v, v2: mark.v, n, press: wiped, text: String(chosen) }} className="pointer-events-none absolute inset-0" />
          {options.map((opt, i) => {
            const k = rowIn(look, o.v, i, n);
            const picked = i === chosen;
            const color = picked ? look.ink.picked : i === at ? look.ink.lit : look.ink.row;
            return (
              <div key={opt.key} id={`${id}-${i}`} role="option" aria-selected={picked} onPointerEnter={() => setAt(i)} onClick={() => choose(i)}
                className={cx('relative flex cursor-pointer items-center gap-3 px-3 text-16', picked && 'font-bold')}
                style={{ height: ROW, color, opacity: k, transform: `translateY(${(1 - k) * -10 + (look.keys && i === at ? 2 : 0) - (look.keys ? 3 : 0)}px)`, transition: 'color 120ms' }}>
                {face(opt.icon)}
                <span className="flex-1 truncate">{opt.label}</span>
                {picked && <Tick k={look.wipe ? part(wiped, 0.5, 1) : 1} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
/** An option's picture: a node as given, or a Material Symbols name drawn as its icon. */
const face = (icon: ReactNode) => (typeof icon === 'string' ? <Icon name={icon} className="text-20" /> : icon);
