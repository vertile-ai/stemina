// Inputs that answer every key and tap. Each is a real input, checkbox, radio or button underneath, so keyboards, forms,
// autofill and screen readers work as the browser gives them. The materials (code cells, keycaps, the display, day cards,
// checks, the panels a field sits on) are scenes in ../../motion/inputs.ts and ../../motion/keyboards.ts, so the phone
// draws the same. With reduced motion everything lands at once.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { cx } from '../cx';
import { Icon } from '../Icon';
import { useOnce, useSpring } from '../../motion/hooks';
import {
  addDays, codeCells, companion, countTone, day, dayBead, dayCard, fullDate, keyAt, keycap, lcd, matches, monthGrid, monthName, radioDot, sameDay, tickBox, weekday, WEEKDAYS,
  type FieldLook, type KeyboardLook, type SearchItem,
} from '../../motion/inputs';
import type { Scene, StageLook } from '../../motion/scene';
import { RollingNumber } from './Counter';
import { SceneView, Stage, useStill } from './Scene';
import { play } from './sound';

const plain = 'w-full rounded-12 border-2 border-line bg-surface px-3 text-16 text-ink outline-none transition-colors placeholder:text-muted focus:border-ink-2';
/** A field drawn by its look's well has no box of its own. */
const bare = 'w-full border-0 bg-transparent px-3 text-16 text-ink outline-none placeholder:text-muted';
// The ring lies outside the well, so it takes the ink of the card round it (`around`), not the well's own.
const around = '[--around:var(--color-ink)]';
const ring = 'outline-offset-2 outline-(--around,var(--color-ink)) has-focus-visible:outline-3';
const spring = 'ease-[cubic-bezier(.3,1.35,.5,1)] motion-reduce:transition-none';
/** A one-off movement on an element as it mounts (a month sliding in). */
function animate(el: Element | null, frames: Keyframe[], ms: number, still: boolean) {
  if (el && !still) el.animate(frames, { duration: ms, easing: 'cubic-bezier(.3,1.5,.5,1)' });
}
const nudge: Keyframe[] = [{ transform: 'none' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }];
/** On its material panel when there is one. */
function On({ look, round, className, children }: { look?: StageLook; round?: number; className?: string; children?: ReactNode }) {
  return look ? <Stage look={look} className={className} style={{ borderRadius: round }}>{children}</Stage> : <div className={className}>{children}</div>;
}

/** Cells of dark glass for a one-time code. A ring waits on the next cell; each digit lights its cell's rim, and when the
 *  code is full a light runs across and the frame turns rainbow. */
export function CodeInput({ value, onChange, label, length = 6 }: { value: string; onChange: (code: string) => void; label: string; length?: number }) {
  const still = useStill();
  const [focus, setFocus] = useState(false);
  const full = value.length === length;
  const done = useSpring(full ? 1 : 0, still, { stiffness: 60, damping: 14 });
  const lit = useSpring(focus ? 1 : 0, still, { stiffness: 400, damping: 30 });
  const pulse = useOnce(value.length || undefined, 300, still);
  return (
    <label className="block">
      <span className="text-14 text-ink-2">{label}</span>
      <span className="relative mt-2 block">
        <SceneView scene={codeCells} frame={{ text: value, n: length, v: done.v, v2: lit.v, press: value && pulse < 1 ? 1 - pulse : 0 }} className="block" />
        <input value={value} inputMode="numeric" autoComplete="one-time-code" maxLength={length} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          onChange={(e) => { const code = e.target.value.replace(/\D/g, '').slice(0, length); play(code.length === length ? 'chime' : 'tick'); onChange(code); }}
          onSelect={(e) => { const el = e.currentTarget; el.setSelectionRange(el.value.length, el.value.length); }}
          className="absolute inset-x-0 top-0 h-17 cursor-text caret-transparent opacity-0" />
      </span>
    </label>
  );
}

/** A search field whose result list unfolds under it. Rows that stop matching fold away, the count rolls, and a pill
 *  slides to the row the arrow keys are on. Enter or a click picks it. `look` draws the field and its panel. */
export function SearchField({ value, onChange, items, onPick, label, placeholder = 'Search', look }: {
  value: string; onChange: (q: string) => void; items: SearchItem[]; onPick: (item: SearchItem) => void; label: string; placeholder?: string; look?: FieldLook;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const still = useStill();
  const list = useRef<HTMLUListElement>(null);
  const [picks, setPicks] = useState(0);
  const payoff = useOnce(picks, 900, still);
  const shown = items.filter((it) => matches(it, value));
  const at = Math.min(active, shown.length - 1);
  const strips = look?.strips;
  const pick = (it: SearchItem) => { play('pop'); onPick(it); setPicks((n) => n + 1); };
  // Strips drop in one after another each time the list opens.
  useEffect(() => {
    if (!open || !strips || still || !list.current) return;
    list.current.querySelectorAll('[role="option"]:not([aria-hidden])').forEach((el, i) =>
      el.animate([{ transform: 'translateY(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 360, delay: i * 60, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' }));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- when it opens
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { setOpen(true); setActive(Math.max(0, Math.min(shown.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))); }
    else if (e.key === 'Enter' && shown[at]) pick(shown[at]);
    else if (e.key === 'Escape') setOpen(false);
    else return;
    e.preventDefault();
  };
  return (
    <On look={look?.card} className={cx(around, look?.card && 'rounded-24 p-4 pb-5')}>
      {look?.payoff && <SceneView scene={look.payoff} frame={{ v: payoff }} className="pointer-events-none absolute inset-x-0 top-1 z-10" />}
      <div onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
        <div className={cx('relative', look?.shadow && 'mr-1.5 mb-1.5')}>
        {look?.shadow && <Stage look={look.shadow} className="absolute inset-0 translate-1.5 rounded-4" />}
        <On look={open && look?.lit ? look.lit : look?.well} round={look?.round} className={cx('relative', look?.shadow ? 'transition-[translate] duration-150 ease-out has-focus:translate-1.5' : look && ring)}>
          <Icon name="search" className={cx('pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-24 text-muted transition-[rotate,scale] duration-300', spring, open && '-rotate-12 scale-110 text-ink')} />
          <input role="combobox" aria-label={label} aria-expanded={open} aria-controls={id} aria-activedescendant={open && shown[at] ? `${id}-${shown[at].id}` : undefined}
            value={value} placeholder={placeholder} onFocus={() => setOpen(true)} onChange={(e) => { onChange(e.target.value); setActive(0); setOpen(true); }} onKeyDown={keys}
            className={cx(look ? bare : plain, 'h-12 pr-24 pl-11')} />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-pill bg-track px-2 text-13 font-bold text-ink-2">
            <RollingNumber value={shown.length} /> {shown.length === 1 ? 'result' : 'results'}
          </span>
        </On>
        </div>
        <div className={cx('grid transition-[grid-template-rows,opacity,translate] duration-300', spring, open ? 'grid-rows-[1fr] opacity-100' : '-translate-y-2 grid-rows-[0fr] opacity-0')}>
          <ul ref={list} id={id} role="listbox" aria-label={label} className={cx('relative min-h-0 overflow-hidden pt-2', strips && 'flex flex-col gap-1.5 pr-2 pb-1 pl-0.5')}>
            {!strips && <li aria-hidden className={cx('absolute inset-x-0 top-2 h-11 rounded-12 bg-ink/8 transition-[translate,opacity] duration-200', spring, !shown.length && 'opacity-0')}
              style={{ translate: `0 ${Math.max(0, at) * 44}px` }} />}
            {items.map((it) => {
              const hit = shown.includes(it);
              const me = hit && shown.indexOf(it) === at;
              return (
                <li key={it.id} id={`${id}-${it.id}`} role="option" aria-selected={me} aria-hidden={!hit || undefined}
                  onPointerDown={(e) => e.preventDefault()} onClick={() => pick(it)} onPointerEnter={() => hit && setActive(shown.indexOf(it))}
                  className={cx('relative flex cursor-pointer items-center justify-between gap-3 overflow-hidden px-3 text-15 transition-[height,opacity,translate] duration-200',
                    hit ? 'h-11 opacity-100' : 'h-0 opacity-0', me ? 'font-bold text-ink' : 'text-ink-2',
                    strips && cx('shrink-0 rounded-4 bg-surface', hit ? 'border-2 border-ink' : 'hidden', me && 'translate-x-1.5'))}>
                  <span className="truncate">{it.label}</span>
                  {it.hint && <span className="shrink-0 text-13 text-muted">{it.hint}</span>}
                </li>
              );
            })}
            {!shown.length && <li className="px-3 py-3 text-14 text-ink-2">Nothing matches “{value}”.</li>}
          </ul>
        </div>
      </div>
    </On>
  );
}

function DayCard({ d, me }: { d: Date; me: boolean }) {
  const still = useStill();
  const v = useSpring(me ? 1 : 0, still, { stiffness: 300, damping: 18 });
  return <SceneView scene={dayCard} frame={{ v: v.v, text: `${weekday(d)} ${d.getDate()}` }} />;
}
/** Days on paper cards along a gentle arc. The chosen day lifts in the middle in a red frame; drag the strip and let go to
 *  land on a day, or tap one. Arrow keys move a day. */
export function DateStrip({ value, onChange, label }: { value: Date; onChange: (d: Date) => void; label: string }) {
  const [anchor, setAnchor] = useState(() => addDays(day(value), -45));
  const [drag, setDrag] = useState<{ x: number; dx: number } | null>(null);
  const [width, setWidth] = useState(320);
  const ref = useRef<HTMLDivElement>(null);
  const keyed = useRef(false);
  const card = 62;
  const idx = Math.round((day(value).getTime() - anchor.getTime()) / 864e5);
  const change = (d: Date) => { play('tick'); onChange(d); };
  // Far outside the window: start a new one around the value (no movement).
  useEffect(() => { if (idx < 5 || idx > 85) setAnchor(addDays(day(value), -45)); }, [idx, value]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  useEffect(() => { if (keyed.current) { ref.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus(); keyed.current = false; } }, [idx]);
  const live = idx - (drag ? drag.dx / card : 0);
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    keyed.current = true;
    change(addDays(day(value), by));
  };
  return (
    <div ref={ref} role="radiogroup" aria-label={label} onKeyDown={keys} className="relative h-32 touch-pan-y overflow-hidden select-none"
      style={{ maskImage: 'linear-gradient(to right, transparent, black 16%, black 84%, transparent)' }}
      // Captured only once it moves: a captured press would never click the day under it.
      onPointerDown={(e) => { if (e.button === 0) setDrag({ x: e.clientX, dx: 0 }); }}
      onPointerMove={(e) => {
        if (!drag) return;
        if (!e.buttons) { setDrag(null); return; }
        const dx = e.clientX - drag.x;
        if (Math.abs(dx) > 6 && !e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId);
        setDrag({ ...drag, dx });
      }}
      onPointerUp={() => { if (drag && Math.abs(drag.dx) > 6) change(addDays(anchor, Math.round(live))); setDrag(null); }}
      onPointerCancel={() => setDrag(null)}>
      <div className={cx('absolute top-5 left-0 flex', !drag && 'transition-[translate] duration-500', spring)} style={{ translate: `${width / 2 - (idx + 0.5) * card + (drag?.dx ?? 0)}px 0` }}>
        {Array.from({ length: 91 }, (_, i) => {
          const d = addDays(anchor, i);
          const far = Math.min(3, Math.abs(i - live));
          const me = i === idx;
          // While dragged, the day in the middle is the one lifted, before it is let go.
          const lifted = i === Math.round(live);
          return (
            <button key={d.getTime()} type="button" role="radio" aria-checked={me} aria-label={fullDate(d)} tabIndex={me ? 0 : -1}
              onClick={() => { if (!me && (!drag || Math.abs(drag.dx) < 6)) change(d); }}
              className="grid w-15.5 shrink-0 place-items-center outline-none [&:focus-visible>span]:outline-3 [&:focus-visible>span]:outline-ink">
              <span className={cx('block rounded-12 outline-offset-2 transition-[translate,scale,rotate,opacity] duration-300', spring)}
                style={{ translate: `0 ${lifted ? -8 : far * far * 2.5}px`, scale: lifted ? '1.12' : String(1 - far * 0.06), rotate: `${(i - live) * 3}deg`, opacity: 1 - far * 0.1 }}>
                <DayCard d={d} me={lifted} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Bead({ on }: { on: boolean }) {
  const still = useStill();
  const v = useSpring(on ? 1 : 0, still, { stiffness: 420, damping: 16 });
  return v.v > 0.01 ? <SceneView scene={dayBead} frame={{ v: v.v }} className="absolute inset-0 m-auto" /> : null;
}
/** A month of days. The chosen day sits in a glass bead that pops in; the arrows slide in the next month from the side it
 *  comes from. Arrow keys move by day and week, across months, and the focus follows. `surface` is its panel. */
export function MonthCalendar({ value, onChange, today = new Date(), surface }: { value: Date; onChange: (d: Date) => void; today?: Date; surface?: StageLook }) {
  const still = useStill();
  const [month, setMonth] = useState(() => new Date(value.getFullYear(), value.getMonth(), 1));
  const from = useRef(0);
  const grid = useRef<HTMLDivElement>(null);
  const keyed = useRef(false);
  const go = (by: number) => { play('tick'); from.current = by; setMonth((m) => new Date(m.getFullYear(), m.getMonth() + by, 1)); };
  // A chosen day in another month brings that month in.
  useEffect(() => {
    if (value.getMonth() !== month.getMonth() || value.getFullYear() !== month.getFullYear()) {
      from.current = value > month ? 1 : -1;
      setMonth(new Date(value.getFullYear(), value.getMonth(), 1));
    }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps -- only a new value moves the month
  // After a key, focus the chosen day, but only in its own month: a day shown greyed at the edge of the old month is
  // replaced when the new month slides in, and the focus would go with it.
  useEffect(() => {
    if (!keyed.current || value.getMonth() !== month.getMonth() || value.getFullYear() !== month.getFullYear()) return;
    const el = grid.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el) { el.focus(); keyed.current = false; }
  });
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!by) return;
    e.preventDefault();
    keyed.current = true;
    play('tick');
    onChange(addDays(value, by));
  };
  const arrow = (by: number) => (
    <button type="button" aria-label={by < 0 ? 'Previous month' : 'Next month'} onClick={() => go(by)}
      className="grid size-11 place-items-center rounded-pill text-ink-2 outline-offset-1 outline-ink hover:bg-track focus-visible:outline-3 active:scale-90">
      <Icon name={by < 0 ? 'chevron_left' : 'chevron_right'} className="text-24" />
    </button>
  );
  return (
    <On look={surface} className={cx('overflow-hidden', surface && 'rounded-24 px-3 pt-2 pb-4')}>
      <div className="flex items-center justify-between">
        {arrow(-1)}
        <h4 aria-live="polite" className="text-16 font-bold">{monthName(month)}</h4>
        {arrow(1)}
      </div>
      <div key={month.getTime()} ref={(el) => { grid.current = el; animate(el, [{ translate: `${from.current * 40}px 0`, opacity: 0 }, { translate: '0 0', opacity: 1 }], 320, still || !from.current); }}
        onKeyDown={keys} className="grid grid-cols-7 text-center">
        {WEEKDAYS.map((w) => <span key={w} aria-hidden className="py-1 text-12 font-bold text-muted">{w.slice(0, 2)}</span>)}
        {monthGrid(month.getFullYear(), month.getMonth()).map((d) => {
          const me = sameDay(d, value);
          const now = sameDay(d, today);
          const out = d.getMonth() !== month.getMonth();
          return (
            <button key={d.getTime()} type="button" aria-label={fullDate(d)} aria-pressed={me} aria-current={now ? 'date' : undefined} tabIndex={me ? 0 : -1}
              onClick={() => { play('tick'); onChange(d); }} className="group relative grid h-10 place-items-center outline-none">
              <Bead on={me} />
              <span className={cx('relative grid size-9 place-items-center rounded-pill text-15 group-focus-visible:outline-3 group-focus-visible:outline-ink',
                me ? 'font-bold text-ink' : now ? 'border-2 border-ink-2 font-bold text-ink' : out ? 'text-muted' : 'text-ink-2 group-hover:bg-track')}>
                {d.getDate()}
              </span>
            </button>
          );
        })}
      </div>
    </On>
  );
}

/** A wheel of options to drag, scroll or arrow through; it settles on the nearest one with a tick. Rows shrink and fade
 *  away from the middle, as on a drum. `surface` is its housing; `big` sets the rows in large figures. */
export function WheelPicker({ options, value, onChange, label, className, surface, big }: {
  options: string[]; value: number; onChange: (i: number) => void; label: string; className?: string; surface?: StageLook; big?: boolean;
}) {
  const still = useStill();
  const row = big ? 48 : 40;
  const [drag, setDrag] = useState<{ y: number; dy: number } | null>(null);
  const p = useSpring(value, still || !!drag, { stiffness: 260, damping: 26 }).v - (drag ? drag.dy / row : 0);
  const set = (i: number) => { const n = Math.max(0, Math.min(options.length - 1, Math.round(i))); if (n !== value) { play('tick'); onChange(n); } };
  const rows = options.map((o, i) => {
    const d = i - p;
    if (Math.abs(d) > (big ? 1.7 : 3)) return null;
    const mid = Math.abs(d) < 0.5;
    return (
      <span key={i} aria-hidden className={cx('absolute inset-x-0 top-1/2 flex items-center justify-center', big ? 'num h-12 text-30' : 'h-10 text-18', mid ? 'font-bold text-ink' : 'text-ink-2')}
        style={{ translate: `0 ${d * row - row / 2}px`, scale: String(1 - Math.min(1, Math.abs(d)) * 0.18 - Math.abs(d) * 0.04), opacity: 1 - Math.abs(d) * 0.32 }}>
        {o}
      </span>
    );
  });
  return (
    <div role="spinbutton" tabIndex={0} aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={options.length - 1} aria-valuetext={options[value]}
      onKeyDown={(e) => {
        const by = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key];
        if (e.key === 'Home') set(0); else if (e.key === 'End') set(options.length - 1); else if (by) set(value + by); else return;
        e.preventDefault();
      }}
      onWheel={(e) => set(value + Math.sign(e.deltaY))}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag({ y: e.clientY, dy: 0 }); }}
      onPointerMove={(e) => drag && setDrag({ ...drag, dy: e.clientY - drag.y })}
      // A tap picks the row under it.
      onPointerUp={(e) => { const r = e.currentTarget.getBoundingClientRect(); if (drag) set(Math.abs(drag.dy) < 4 ? value + (e.clientY - r.top - r.height / 2) / row : p); setDrag(null); }}
      onPointerCancel={() => setDrag(null)}
      className={cx('relative h-50 cursor-grab touch-none rounded-24 outline-offset-2 outline-ink select-none focus-visible:outline-3 active:cursor-grabbing', className)}>
      {surface ? <Stage look={surface} className="absolute inset-0 rounded-24">{rows}</Stage> : (
        <div className="absolute inset-0 overflow-hidden rounded-16 bg-inset">
          <span aria-hidden className="absolute inset-x-2 top-1/2 h-10 -translate-y-1/2 rounded-12 border-2 border-line bg-surface" />
          {rows}
        </div>
      )}
    </div>
  );
}

/** `strike` fades and strikes a ticked label, for tasks; `fly` is the row's place when it flies in on mount. */
function Check({ checked, look, children, onChange, name, type = 'checkbox', hint, strike = type === 'checkbox', fly }: {
  checked: boolean; look: Scene; children: ReactNode; onChange: () => void; name?: string; type?: 'checkbox' | 'radio'; hint?: string; strike?: boolean; fly?: number;
}) {
  const still = useStill();
  const [held, setHeld] = useState(false);
  const row = useRef<HTMLLabelElement>(null);
  useEffect(() => {
    if (fly === undefined || still || !row.current) return;
    row.current.animate([{ transform: 'translate(-24px, 18px) rotate(-4deg)', opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 520, delay: fly * 70, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on mount
  const v = useSpring(checked ? 1 : 0, still, { stiffness: 380, damping: 20 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 });
  return (
    <label ref={row} onPointerDown={() => setHeld(true)} onPointerUp={() => setHeld(false)} onPointerLeave={() => setHeld(false)}
      className={cx('relative flex min-h-11 cursor-pointer items-center gap-3 rounded-12 px-2', ring)}>
      <input type={type} name={name} checked={checked} onChange={() => { play(type === 'radio' || !checked ? 'pop' : 'tick'); onChange(); }} className="sr-only" />
      <SceneView scene={look} frame={{ v: v.v, press: press.v }} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className={cx('relative text-15 transition-colors duration-300', checked && strike ? 'text-muted' : 'text-ink')}>
          {children}
          {strike && <span aria-hidden className={cx('absolute inset-x-0 top-1/2 h-0.5 origin-left rounded-pill bg-muted transition-[scale] duration-300 ease-out', checked ? 'scale-x-100' : 'scale-x-0')} />}
        </span>
        {hint && <span className="block text-13 text-ink-2">{hint}</span>}
      </span>
    </label>
  );
}

/** A list to tick off. The box fills, its tick draws, the text fades and is struck through, and the count rolls on.
 *  With `settings` it is a group of switches instead: ticked means on, so there is no strike and no count, and the rows
 *  fly in. `look` draws the box; `surface` is its panel. */
export function Checklist({ title, items, done, onToggle, look = tickBox, surface, settings }: {
  title: string; items: { id: string; label: string }[]; done: string[]; onToggle: (id: string) => void; look?: Scene; surface?: StageLook; settings?: boolean;
}) {
  const count = items.filter((it) => done.includes(it.id)).length;
  return (
    <On look={surface} className={cx(surface && 'rounded-24 px-3 pt-3 pb-4')}>
      <fieldset>
        <legend className="flex w-full flex-wrap items-baseline justify-between gap-x-3 px-2 pb-1 text-16 font-bold">
          {title}
          {!settings && <span className="text-14 text-ink-2"><RollingNumber value={count} /> of {items.length} done</span>}
        </legend>
        {items.map((it, i) => <Check key={it.id} checked={done.includes(it.id)} look={look} onChange={() => onToggle(it.id)} strike={!settings} fly={settings ? i : undefined}>{it.label}</Check>)}
      </fieldset>
    </On>
  );
}

/** One field and a round add button; the plus turns as the entry is sent. Enter works too. `look` draws the field. */
export function AddField({ onAdd, label, placeholder, look }: { onAdd: (text: string) => void; label: string; placeholder?: string; look?: FieldLook }) {
  const still = useStill();
  const [text, setText] = useState('');
  const plus = useRef<SVGSVGElement>(null);
  const send = () => {
    const t = text.trim();
    if (!t) return;
    play('pop');
    onAdd(t);
    setText('');
    animate(plus.current, [{ rotate: '0deg' }, { rotate: '180deg' }], 420, still);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(); }}>
      <On look={look?.well} round={look?.round} className={cx('relative', look && ring)}>
        <Icon name="edit" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-20 text-ink-2" />
        <input value={text} onChange={(e) => setText(e.target.value)} aria-label={label} placeholder={placeholder} maxLength={64} className={cx(look ? bare : plain, 'h-13 pr-14 pl-11')} />
        <button type="submit" aria-label={label} disabled={!text.trim()}
          className="absolute top-1.5 right-1.5 grid size-10 place-items-center rounded-pill bg-ink text-surface outline-offset-2 outline-ink transition-[scale] focus-visible:outline-3 active:scale-90 disabled:bg-track disabled:text-muted">
          <svg ref={plus} aria-hidden viewBox="0 0 24 24" className="size-6"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" /></svg>
        </button>
      </On>
    </form>
  );
}

/** One choice of a few. A pill glides to the chosen row and its dot pops in. `look` draws the dot; `band` draws the pill
 *  as material. */
export function RadioChoices({ label, options, value, onChange, look = radioDot, band }: {
  label: string; options: { id: string; label: string; hint?: string }[]; value: string; onChange: (id: string) => void; look?: Scene; band?: StageLook;
}) {
  const name = useId();
  const at = options.findIndex((o) => o.id === value);
  const tall = options.some((o) => o.hint) ? 60 : 44;
  return (
    <fieldset className="relative">
      <legend className="px-2 pb-1 text-16 font-bold">{label}</legend>
      <div className="relative">
        <span aria-hidden className={cx('absolute inset-x-0 top-0 overflow-hidden rounded-pill transition-[translate] duration-300', !band && 'rounded-12 bg-ink/8', spring, at < 0 && 'opacity-0')}
          style={{ height: tall, translate: `0 ${Math.max(0, at) * tall}px` }}>{band && <Stage look={band} className="size-full" />}</span>
        {options.map((o) => (
          <div key={o.id} style={{ height: tall }} className="flex items-center">
            <div className="w-full"><Check type="radio" name={name} checked={o.id === value} look={look} onChange={() => onChange(o.id)} hint={o.hint} fly={options.indexOf(o)}>{o.label}</Check></div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

/** A keyboard and a display (`inputs.companion`, `typewriter`, `garden`, `melody`, `laser`): typed letters land on the
 *  display and the key goes down. Type on the real keyboard, or tap the drawn keys. Enter calls `onSubmit`. */
export function TypingScene({ value, onChange, label, look = companion, placeholder, onSubmit }: {
  value: string; onChange: (s: string) => void; label: string; look?: KeyboardLook; placeholder?: string; onSubmit?: (s: string) => void;
}) {
  const still = useStill();
  const input = useRef<HTMLInputElement>(null);
  const [focus, setFocus] = useState(false);
  const [keys, setKeys] = useState({ typed: 0, deleted: 0, sent: 0 });
  const k = useOnce(keys.typed, 380, still);
  const del = useOnce(keys.deleted, 320, still);
  const sent = useOnce(keys.sent, 1100, still);
  const lit = useSpring(focus ? 1 : 0, still);
  const [shift, setShift] = useState(false);
  // Fast taps can land before the last one is drawn, so typing goes by these and not by what is on screen.
  const latest = useRef(value);
  latest.current = value;
  const upper = useRef(false);
  const setUpper = (on: boolean) => { upper.current = on; setShift(on); };
  const type = (next: string) => {
    const grew = next.length > latest.current.length;
    latest.current = next;
    play(look.sound);
    onChange(next);
    setKeys((s) => (grew ? { ...s, typed: s.typed + 1 } : { ...s, deleted: s.deleted + 1 }));
  };
  const enter = () => { if (!latest.current.trim()) return; play('chime'); onSubmit?.(latest.current); setKeys((s) => ({ ...s, sent: s.sent + 1 })); };
  // A tap on a drawn key types it; the field keeps its focus, so a phone's own keyboard does not jump up.
  const tap = (e: PointerEvent<HTMLDivElement>) => {
    if (e.target === input.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    const key = keyAt(look, ((e.clientX - r.left) * look.w) / r.width, ((e.clientY - r.top) * look.h) / r.height);
    if (!key) return;
    e.preventDefault();
    if (key === '⏎') enter(); else if (key === '⌫') { if (latest.current) type(latest.current.slice(0, -1)); } else if (key === '⇧') { play(look.sound); setUpper(!upper.current); } else { type(latest.current + (upper.current ? key.toUpperCase() : key)); setUpper(false); }
  };
  const [x, y, w, h] = look.screen;
  return (
    <div className="relative mx-auto w-full max-w-100 select-none" onPointerDown={tap}>
      <SceneView scene={look} className="block h-auto w-full" frame={{ text: value, n: value.length, v: lit.v, vel: shift ? 1 : 0, press: keys.typed && k < 1 ? 1 - k : 0, over: keys.deleted && del < 1 ? del - 1 : 0, v2: keys.sent && sent < 1 ? sent : 0 }} />
      <input ref={input} value={value} aria-label={label} placeholder={placeholder} spellCheck={false} autoComplete="off"
        onChange={(e) => type(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enter(); } }}
        style={{ left: `${(x / look.w) * 100}%`, top: `${(y / look.h) * 100}%`, width: `${(w / look.w) * 100}%`, height: `${(h / look.h) * 100}%` }}
        className="absolute cursor-text rounded-12 bg-transparent text-transparent caret-transparent outline-offset-2 outline-current placeholder:text-transparent focus-visible:outline-2" />
    </div>
  );
}

/** A text area that grows with its text, with a count that rolls and warns near the limit; past it, the field says so in
 *  words. `look` draws the well and its panel. */
export function TextArea({ value, onChange, label, max, placeholder, look }: { value: string; onChange: (s: string) => void; label: string; max: number; placeholder?: string; look?: FieldLook }) {
  const still = useStill();
  const count = useRef<HTMLSpanElement>(null);
  const n = [...value.replace(/\n/g, '')].length;
  const tone = countTone(n, max);
  const over = n > max;
  useEffect(() => { if (over) animate(count.current, nudge, 260, still); }, [n]); // eslint-disable-line react-hooks/exhaustive-deps -- nudge on each key past the limit
  return (
    <On look={look?.card} className={cx(around, look?.card && 'rounded-24 px-4 pt-3 pb-5')}>
      <label className="block">
        <span className={cx('flex items-center gap-2', look?.card ? 'text-16 font-bold text-ink' : 'text-14 text-ink-2')}>{label}</span>
        <On look={look?.well} round={look?.round} className={cx('relative mt-2', look && ring)}>
          <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-invalid={over || undefined}
            className={cx(look ? bare : plain, 'block min-h-28 resize-none py-3 pb-9 leading-relaxed field-sizing-content', !look && over && 'border-weak focus:border-weak')} />
          <span ref={count} className={cx('absolute right-3 bottom-2 flex items-center gap-1 text-13 font-bold num', { weak: 'text-weak', warn: 'text-warn', muted: 'text-ink-2' }[tone])}>
            {over && <><Icon name="error" className="text-16" />Too long ·</>}
            <RollingNumber value={n} /> / {max}
          </span>
        </On>
      </label>
    </On>
  );
}

const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', '⌫'];
function Keycap({ k, onPress }: { k: string; onPress: () => void }) {
  const still = useStill();
  const [held, setHeld] = useState(false);
  const p = useSpring(held ? 1 : 0, still, { stiffness: 900, damping: 30 });
  return (
    <button type="button" aria-label={k === '⌫' ? 'Delete' : k === '.' ? 'Decimal point' : k} onClick={() => { play('click'); onPress(); }}
      onPointerDown={() => setHeld(true)} onPointerUp={() => setHeld(false)} onPointerLeave={() => setHeld(false)}
      className="grid min-h-13 touch-manipulation place-items-center rounded-12 outline-offset-1 outline-ink focus-visible:outline-3">
      <SceneView scene={keycap} frame={{ text: k, n: k === '⌫' ? 1 : 0, press: p.v }} className="block h-auto w-full" />
    </button>
  );
}
/** A number pad of thick keycaps that sink into their wells with light under them; each digit lands on a liquid crystal
 *  display. For numeric answers. The keyboard works too. `surface` is the body it is set in. */
export function Keypad({ value, onChange, label, unit, surface }: { value: string; onChange: (s: string) => void; label: string; unit?: string; surface?: StageLook }) {
  const still = useStill();
  const pulse = useOnce(value || undefined, 260, still);
  // Fast presses can land before the last one is drawn.
  const latest = useRef(value);
  latest.current = value;
  const press = (key: string) => {
    const now = latest.current;
    if (key === '⌫') onChange(latest.current = now.slice(0, -1));
    else if (key === '.' ? !now.includes('.') : now.replace('.', '').length < 9) onChange(latest.current = now + key);
  };
  return (
    <On look={surface} className={cx(surface && 'rounded-24 px-4 pt-4 pb-5')}>
      <div onKeyDown={(e) => { const key = e.key === 'Backspace' ? '⌫' : e.key; if (KEYS.includes(key)) { e.preventDefault(); play('click'); press(key); } }}>
        <output aria-label={label} className="block">
          <SceneView scene={lcd} frame={{ text: value ? value + (unit ? ` ${unit}` : '') : '', press: value && pulse < 1 ? 1 - pulse : 0 }} className="block" />
          <span className="sr-only">{value || '0'} {unit}</span>
        </output>
        <div className="mt-2 grid grid-cols-3 gap-x-2">
          {KEYS.map((key) => <Keycap key={key} k={key} onPress={() => press(key)} />)}
        </div>
      </div>
    </On>
  );
}
