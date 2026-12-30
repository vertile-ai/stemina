// Cards that move as a group: a pile you throw away one by one, and a fan (arc, ring or spotlight) you turn through. The
// single cards (flip, tilt, reveal, expand) are in ./CardFaces.tsx and the choosers (compare, choice, regroup, deal) in
// ./CardChoosers.tsx; all share the numbers in ../../motion/cards.ts and the Card look.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { cx } from '../cx';
import { IconButton } from '../Button';
import { depthOf, dragPlace, FAN, fanOffset, fanPlace, flyPlace, SETTLE, SETTLE_MS, settleIndex, stackPlace, STACK_DEPTH, throwOf, type FanLayout } from '../../motion/cards';
import { useSpring } from '../../motion/hooks';
import { face } from './CardFaces';
import { useStill } from './Scene';
import './cards.css';

export * from './CardFaces';
export * from './CardChoosers';

/** Pointer tracking for a horizontal drag: offset and speed (px/s), and whether it moved enough to not be a tap. */
function useDrag(onEnd: (dx: number, vx: number) => void) {
  const [dx, setDx] = useState<number | null>(null);
  const s = useRef({ x: 0, last: 0, t: 0, vx: 0, moved: false, id: -1 });
  return {
    dx,
    moved: () => s.current.moved,
    handlers: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => { s.current = { x: e.clientX, last: e.clientX, t: e.timeStamp, vx: 0, moved: false, id: e.pointerId }; setDx(0); },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const c = s.current;
        if (dx === null || e.pointerId !== c.id) return;
        // Capture only once it is a drag, so taps still reach buttons inside the card.
        if (!c.moved && Math.abs(e.clientX - c.x) > 6) { c.moved = true; e.currentTarget.setPointerCapture(e.pointerId); }
        const dt = Math.max(1, e.timeStamp - c.t);
        c.vx = c.vx * 0.5 + ((e.clientX - c.last) / dt) * 1000 * 0.5;
        c.last = e.clientX;
        c.t = e.timeStamp;
        if (c.moved) setDx(e.clientX - c.x);
      },
      onPointerUp: () => { if (dx !== null) onEnd(s.current.moved ? dx : 0, s.current.vx); setDx(null); },
      onPointerCancel: () => { if (dx !== null) onEnd(0, 0); setDx(null); },
    },
  };
}

/** A pile of cards: drag the top one away (or press next, or the right arrow key) and the next rises; it tucks in at the
 *  back, so the pile goes round. Back (left arrow) brings the last one back. For a list of mistakes to go through. */
export function CardStack<T>({ items, render, label, flush, className }: {
  items: T[]; render: (item: T) => ReactNode; label: string;
  /** The content fills each card to its edge (a print or photo), with a deeper shadow. */
  flush?: boolean; className?: string;
}) {
  const still = useStill();
  const n = items.length;
  const [top, setTop] = useState(0);
  const [flying, setFlying] = useState<{ i: number; dir: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const shown = ((top % n) + n) % n;
  const next = (dir: number) => { if (n < 2) return; setFlying({ i: shown, dir }); setTop(top + 1); };
  const back = () => { if (n > 1) { setFlying(null); setTop(top - 1); } };
  const drag = useDrag((dx, vx) => { const dir = throwOf(dx, vx, box.current?.clientWidth ?? 300); if (dir) next(dir); });
  // The thrown card flies out on top, then drops behind the pile.
  useEffect(() => {
    if (!flying) return;
    const t = setTimeout(() => setFlying(null), still ? 0 : 200);
    return () => clearTimeout(t);
  }, [flying, still]);
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); next(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
  };
  const w = box.current?.clientWidth ?? 300;
  return (
    <div className={cx('flex flex-col gap-3', className)}>
      <div ref={box} tabIndex={0} role="group" aria-roledescription="card stack" aria-label={label} onKeyDown={keys}
        className="grid rounded-(--card-radius) outline-offset-4 outline-brand-ink focus-visible:outline-3" style={{ paddingBottom: STACK_DEPTH * 10 }}>
        {items.map((item, i) => {
          const d = depthOf(i, top, n);
          const fly = flying?.i === i;
          const held = d === 0 && drag.dx !== null && !fly;
          let transform: string;
          let opacity = 1;
          if (fly) { const p = flyPlace(flying.dir, w); transform = `translate(${p.x}px, ${p.y}px) rotate(${p.rot}deg)`; }
          else if (held) { const p = dragPlace(drag.dx ?? 0, 0); transform = `translate(${p.x}px, ${p.y}px) rotate(${p.rot}deg)`; }
          else { const p = stackPlace(d); transform = `translateY(${p.y}px) scale(${p.scale})`; opacity = p.o; }
          return (
            <div key={i} inert={d !== 0} aria-hidden={d !== 0} {...(d === 0 && !fly ? drag.handlers : {})}
              className={cx(face, 'col-start-1 row-start-1 origin-bottom touch-pan-y select-none', flush ? 'ui-stack-flush' : 'p-5', d === 0 && 'cursor-grab active:cursor-grabbing')}
              style={{
                transform, opacity, zIndex: fly ? n + 1 : n - d,
                transition: still || held ? 'none' : `transform ${SETTLE_MS}ms ${SETTLE}, opacity 200ms`,
              }}>
              {render(item)}
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-3">
        <IconButton icon="arrow_back" label="Previous card" onClick={back} disabled={n < 2} />
        <p aria-live="polite" className="text-14 font-bold text-ink-2 tabular-nums">{shown + 1} of {n}</p>
        <IconButton icon="arrow_forward" label="Next card" onClick={() => next(1)} disabled={n < 2} />
      </div>
    </div>
  );
}

/** Cards in an arc, a ring or a spotlight row, the focus in front. Drag to turn it (it runs on a little and settles), tap
 *  a card or use the arrows to bring it forward. `caption` names the focused card under the fan. */
export function CardFan<T>({ items, render, layout = 'arc', label, caption, className }: {
  items: T[]; render: (item: T, focus: boolean) => ReactNode; layout?: FanLayout; label: string; caption?: (item: T) => ReactNode; className?: string;
}) {
  const still = useStill();
  const n = items.length;
  const wrap = layout === 'ring';
  const size = FAN[layout];
  const step = size.w * 0.9;
  // A fan that does not go round starts in the middle, so both sides show.
  const [index, setIndex] = useState(wrap ? 0 : Math.floor((n - 1) / 2));
  const go = (i: number) => setIndex(wrap ? i : Math.min(n - 1, Math.max(0, i)));
  const drag = useDrag((dx, vx) => go(settleIndex(index - dx / step, -vx / step, n, wrap)));
  const at = useSpring(index - (drag.dx ?? 0) / step, still, { stiffness: 220, damping: 24 });
  const box = useRef<HTMLDivElement>(null);
  const w = box.current?.clientWidth ?? 360;
  const focus = ((index % n) + n) % n;
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
  };
  return (
    <div className={cx('flex flex-col gap-2', className)}>
      <div ref={box} tabIndex={0} role="group" aria-roledescription="carousel" aria-label={label} onKeyDown={keys} {...drag.handlers}
        className="relative touch-pan-y select-none overflow-clip rounded-16 outline-offset-2 outline-brand-ink [overflow-clip-margin:20px] focus-visible:outline-3" style={{ height: size.stage }}>
        {items.map((item, i) => {
          const d = fanOffset(i, at.v, n, wrap);
          if (Math.abs(d) > 4.5) return null;
          const p = fanPlace(layout, d, w);
          const front = fanOffset(i, index, n, wrap) === 0;
          return (
            <div key={i} aria-hidden={!front} onClick={() => { if (!drag.moved()) go(index + fanOffset(i, index, n, wrap)); }}
              className={cx(face, 'absolute left-1/2 top-3 cursor-pointer overflow-hidden', p.dim >= 1 && 'invisible')}
              style={{ width: size.w, height: size.h, marginLeft: -size.w / 2, zIndex: Math.round(p.z), transform: `translate(${p.x}px, ${p.y}px) rotate(${p.rot}deg) scale(${p.scale * p.squash}, ${p.scale})` }}>
              <div inert={!front} className="h-full w-full">{render(item, front)}</div>
              <div className="pointer-events-none absolute inset-0 bg-bg" style={{ opacity: Math.min(1, p.dim) * 0.6 }} />
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-3">
        <IconButton icon="chevron_left" label="Previous" onClick={() => go(index - 1)} disabled={!wrap && index <= 0} />
        <div aria-live="polite" className="min-w-0 flex-1 text-center text-14 font-bold">{caption?.(items[focus])}</div>
        <IconButton icon="chevron_right" label="Next" onClick={() => go(index + 1)} disabled={!wrap && index >= n - 1} />
      </div>
    </div>
  );
}
