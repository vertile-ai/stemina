// Navigation on real tab buttons: a tablist with one tab per item, arrow keys, Home and End move the selection, and the
// scene (../../motion/navs.ts) draws the bar and its moving mark. Each button holds its icon and name where the look's
// `item()` puts them, so they move with the drawing. Looks with `drag` also follow a finger along the bar.
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import type { Colors } from '../../tokens';
import { bulge, dots, underline, type Ink, type NavLook, type Pose } from '../../motion/navs';
import { useSpring } from '../../motion/hooks';
import { clamp, range, type Frame } from '../../motion/scene';
import { cx } from '../cx';
import { Icon } from '../Icon';
import { cssColors, SceneView, useStill, useWidth } from './Scene';
import { play } from './sound';

export interface NavItem<K extends string = string> {
  key: K;
  label: string;
  /** A picture or icon node, or a Material Symbols name. */
  icon?: ReactNode;
  /** A count or short word in a bubble on the icon ("3", "new"). */
  badge?: string | number;
}
interface Props<K extends string> {
  items: NavItem<K>[];
  value: K;
  onChange: (key: K) => void;
  /** The tablist's name for screen readers ("Main", "Sections"). */
  label: string;
  look?: NavLook;
  className?: string;
}
/** A look's colour name or fixed colour, as CSS. */
export const navInk = (ink: Ink) => (ink in cssColors ? cssColors[ink as keyof Colors] : ink);

/** Rest and selected colours of the same content, crossfaded by `on`; the scene's colours are CSS variables, which
 *  cannot be mixed. */
function Inked({ on, rest, ink, children }: { on: number; rest: Ink; ink: Ink; children: ReactNode }) {
  return (
    <span className="grid">
      <span className="col-start-1 row-start-1" style={{ color: navInk(rest), opacity: 1 - on }}>{children}</span>
      <span className="col-start-1 row-start-1" style={{ color: navInk(ink), opacity: on }}>{children}</span>
    </span>
  );
}

/** An item's icon and name, placed and inked by its pose, inside its button whose left edge is at `left`. Shared with
 *  <RadialMenu>. */
export function PoseFace({ pose: p, item, left, look }: {
  pose: Pose; item: Omit<NavItem, 'key'>; left: number; look: Pick<NavLook, 'ink' | 'rest' | 'icon' | 'text'> & { name?: Ink };
}) {
  const on = p.on ?? 0;
  const rest = look.rest ?? 'muted';
  const ink = look.ink ?? 'brandInk';
  const size = look.icon ?? 24;
  // Where the name opens beside the icon, the badge crosses to the icon's other side.
  const badgeLeft = size * 0.75 - (p.start ? (size * 0.75 + 10) * (p.label ?? 0) : 0);
  return (
    <>
      {item.icon !== undefined && (
        <span aria-hidden className="absolute flex items-center justify-center"
          style={{ left: p.x - left, top: p.y, fontSize: size, transform: `translate(-50%, -50%) scale(${(p.s ?? 1) * (p.sx ?? 1)}, ${p.s ?? 1})` }}>
          <Inked on={on} rest={rest} ink={ink}>{typeof item.icon === 'string' ? <Icon name={item.icon} className="" /> : item.icon}</Inked>
          {item.badge !== undefined && (
            <span className="absolute -top-1 min-w-5 rounded-pill px-1 text-center text-12 font-bold leading-5 outline-2 outline-surface"
              style={{ left: badgeLeft, background: cssColors.ink, color: cssColors.surface }}>{item.badge}</span>
          )}
        </span>
      )}
      {(p.label ?? 0) > 0.01 && (
        <span aria-hidden className="absolute whitespace-nowrap font-bold leading-none"
          style={{ left: (p.lx ?? p.x) - left, top: p.ly ?? p.y + 20, fontSize: look.text ?? 12, opacity: p.label, transform: `translate(${p.start ? 0 : '-50%'}, -50%)` }}>
          {look.name ? <span style={{ color: navInk(look.name) }}>{item.label}</span> : <Inked on={on} rest={rest} ink={ink}>{item.label}</Inked>}
        </span>
      )}
    </>
  );
}

/** A bottom bar or row of places. `look` picks the drawing (`navs.bulge`, `navs.ink` …); bulge is the default. */
export function NavBar<K extends string>({ items, value, onChange, label, look = bulge, className }: Props<K>) {
  const still = useStill();
  const [ref, w] = useWidth<HTMLDivElement>(320);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const n = items.length;
  const index = Math.max(0, items.findIndex((it) => it.key === value));
  const [drag, setDrag] = useState<number | null>(null);
  const [held, setHeld] = useState(false);
  const start = useRef<{ x: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const span = Math.max(1, n - 1);
  const target = (drag ?? index) / span;
  // The mark follows a finger closely and settles with a little bounce; its trailing twin is slower.
  const a = useSpring(target, still, drag === null ? { stiffness: 380, damping: 26 } : { stiffness: 900, damping: 50 });
  const b = useSpring(target, still, { stiffness: 150, damping: 20 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 420, damping: 24 });
  const f: Frame = { w, h: look.h, v: a.v, v2: b.v, vel: a.vel * span, press: press.v, over: 0, t: 0, n, text: '', c: cssColors, still, img: {} };

  const pick = (i: number) => { const k = items[clamp(i, 0, n - 1)].key; if (k !== value) { play('tick'); onChange(k); } };
  const at = (e: PointerEvent<HTMLDivElement>) => clamp(((e.clientX - e.currentTarget.getBoundingClientRect().left) / w) * n - 0.5, 0, n - 1);
  const down = (e: PointerEvent<HTMLDivElement>) => { setHeld(true); if (look.drag) start.current = { x: e.clientX, moved: false }; };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s) return;
    if (!s.moved && Math.abs(e.clientX - s.x) > 6) { s.moved = true; e.currentTarget.setPointerCapture(e.pointerId); }
    if (s.moved) setDrag(at(e));
  };
  const up = () => {
    if (start.current?.moved && drag !== null) {
      pick(Math.round(drag));
      // The click that ends a drag must not also pick the tab under the finger.
      dragged.current = true;
      setTimeout(() => { dragged.current = false; });
    }
    start.current = null;
    setDrag(null);
    setHeld(false);
  };
  const keys = (e: KeyboardEvent) => {
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const i = (next + n) % n;
    pick(i);
    tabs.current[i]?.focus();
  };

  return (
    <div ref={ref} role="tablist" aria-label={label} onKeyDown={keys} onDragStart={(e) => e.preventDefault()} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      className={cx('relative select-none', look.drag && 'touch-pan-y', className)}>
      <SceneView scene={look} frame={f} className="block" />
      {items.map((it, i) => {
        const p = look.item(f, i);
        const hw = p.hw ?? Math.max(44, w / n);
        const left = (p.bx ?? p.x) - hw / 2;
        return (
          <button key={it.key} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" aria-selected={i === index} tabIndex={i === index ? 0 : -1}
            aria-label={it.badge === undefined ? it.label : `${it.label}, ${it.badge}`} onClick={() => !dragged.current && pick(i)}
            className="absolute top-0 cursor-pointer rounded-12 outline-offset-2 outline-brand-ink focus-visible:outline-3"
            style={{ left, width: hw, height: look.h, opacity: p.o }}>
            <PoseFace pose={p} item={it} left={left} look={look} />
          </button>
        );
      })}
    </div>
  );
}

/** Sections within a page, by name. `look`: `navs.underline` (default), `pill`, `keys` or `slide`. */
export function Tabs<K extends string>({ look = underline, ...rest }: Omit<Props<K>, 'items'> & { items: { key: K; label: string }[] }) {
  return <NavBar look={look} {...rest} />;
}

/** Dots for the pages of a carousel or a short walkthrough; each dot is a tab. */
export function Pager({ count, value, onChange, label = 'Pages', look = dots, className }: {
  count: number; value: number; onChange: (page: number) => void; label?: string; look?: NavLook; className?: string;
}) {
  const items = range(count).map((i) => ({ key: String(i), label: `Page ${i + 1} of ${count}` }));
  return <NavBar items={items} value={String(value)} onChange={(k) => onChange(Number(k))} label={label} look={look} className={className} />;
}
