// Pull to refresh on the web. The list is its own scroll box over the scene (../../motion/pulls.ts), whose top `peek` px
// always show. Pulled down at its top (finger or mouse) the list slides down and uncovers the rest; the same finger
// distance (TRIGGER) arms every look, and the hint under the scene says when letting go will refresh. It only takes a
// drag that starts at the top and goes down, so normal scrolling, clicks and text stay the browser's. Keyboard and screen
// reader users get a Refresh button and a status.
import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react';
import { cx } from '../cx';
import { Icon } from '../Icon';
import { leap, MIN_SHOW, rubber, TRIGGER, type PullLook } from '../../motion/pulls';
import { useClock, useSpring } from '../../motion/hooks';
import { SceneView, useStill } from './Scene';
import { play } from './sound';
import './pull-to-refresh.css';

/** A drag shorter than this is a click. */
const SLOP = 6;

/** `className` sizes the box (give it a height). */
export function PullToRefresh({ refreshing, onRefresh, look = leap, className, children }: {
  refreshing: boolean; onRefresh: () => void; look?: PullLook; className?: string; children: ReactNode;
}) {
  const still = useStill();
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const [pull, setPull] = useState<number | null>(null);
  const [fired, setFired] = useState(false);
  const t = useClock(fired || refreshing);
  const open = refreshing || (fired && t < MIN_SHOW);
  const v = useSpring(pull ?? (open ? 1 : 0), still || pull !== null, { stiffness: 260, damping: 26 });
  const press = useSpring(open ? 1 : 0, still, { stiffness: 300, damping: 26 });
  const armed = !open && pull !== null && pull >= 1;
  const fire = () => { setFired(true); play(look.sound); onRefresh(); };
  // Clear the release once the header has closed, so the next pull starts from the pulling pose.
  useEffect(() => { if (fired && !open && v.v < 0.01) setFired(false); }, [fired, open, v.v]);
  // A tick as the pull passes the point where letting go refreshes.
  useEffect(() => { if (armed) play('tick'); }, [armed]);

  const begin = (y: number) => { start.current = !open && (box.current?.scrollTop ?? 1) <= 0 ? y : null; };
  /** Returns true while the drag is a pull, so the caller stops the page from scrolling. */
  const drag = (y: number) => {
    if (start.current === null) return false;
    const dy = y - start.current;
    if (pull === null && dy < SLOP) { if (dy < 0) start.current = null; return false; }
    // The few px before the pull began may have started a text selection.
    if (pull === null) getSelection()?.removeAllRanges();
    setPull(rubber(dy - SLOP));
    return true;
  };
  const end = () => {
    start.current = null;
    if (pull !== null && pull >= 1) fire();
    setPull(null);
  };

  // Touch: a passive-free listener, the only way to stop the browser scrolling (or reloading) once the pull is ours.
  const latest = useRef({ begin, drag, end });
  latest.current = { begin, drag, end };
  useEffect(() => {
    // On the whole frame: the peeking header can be pulled too.
    const el = frame.current;
    if (!el) return;
    const ts = (e: TouchEvent) => latest.current.begin(e.touches[0].clientY);
    const tm = (e: TouchEvent) => { if (latest.current.drag(e.touches[0].clientY)) e.preventDefault(); };
    const te = () => latest.current.end();
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchmove', tm, { passive: false });
    el.addEventListener('touchend', te);
    el.addEventListener('touchcancel', te);
    return () => { el.removeEventListener('touchstart', ts); el.removeEventListener('touchmove', tm); el.removeEventListener('touchend', te); el.removeEventListener('touchcancel', te); };
  }, []);
  const mouse = (e: PointerEvent, fn: () => void) => { if (e.pointerType === 'mouse') fn(); };
  const hint = open ? 'Refreshing…' : armed ? 'Release to refresh' : 'Pull to refresh';

  return (
    <div ref={frame} className={cx('relative overflow-hidden rounded-16 bg-bg', className)} style={{ userSelect: pull !== null ? 'none' : undefined }}
      onPointerDown={(e) => mouse(e, () => { if (e.button === 0) begin(e.clientY); })}
      onPointerMove={(e) => mouse(e, () => { if (drag(e.clientY) && !e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId); })}
      onPointerUp={(e) => mouse(e, end)} onPointerCancel={(e) => mouse(e, end)}>
      <div className="absolute inset-x-0 top-0">
        <SceneView scene={look} frame={{ v: Math.max(0, v.v), press: press.v, t: open || fired ? t : 0 }} className="block" />
      </div>
      <div ref={box} aria-busy={open} className="ui-pull-list relative overflow-y-auto overscroll-y-contain bg-bg"
        style={{ height: `calc(100% - ${look.peek}px)`, transform: `translateY(${look.peek + Math.max(0, v.v) * TRIGGER}px)` }}
        onClickCapture={(e) => { if (v.v > 0.05 && !open) e.stopPropagation(); }}>
        <div aria-hidden data-armed={armed || undefined} className="ui-pull-hint flex h-8 items-center justify-center gap-1 text-12 font-bold text-muted">
          <Icon name={open ? 'refresh' : 'arrow_downward'} className={cx('text-16', open && !still && 'animate-spin')} />{hint}
        </div>
        <button type="button" onClick={() => !open && fire()} className="sr-only focus:not-sr-only focus:m-2 focus:rounded-8 focus:bg-surface focus:px-3 focus:py-2 focus:text-14">Refresh</button>
        <span role="status" className="sr-only">{open ? 'Refreshing' : armed ? 'Release to refresh' : ''}</span>
        {children}
      </div>
    </div>
  );
}
