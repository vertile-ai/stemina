import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { IconButton } from '../Button';
import { useSpring } from '../../motion/hooks';
import { clamp } from '../../motion/scene';
import { useStill } from './Scene';
import './deck.css';

export interface DeckItem { title: string; meta: string; progress: number }

/** The selected folder stays in place while its progress sheet slides out. */
export function PullDeck({ items, label, index, expanded, onChange }: {
  items: DeckItem[]; label: string; index: number; expanded: boolean;
  onChange: (index: number, expanded: boolean) => void;
}) {
  const still = useStill();
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef({ x: 0, y: 0, id: -1 });
  const lastWheel = useRef(-Infinity);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const slide = useSpring(index, still, { stiffness: 330, damping: 30 });
  const lift = useSpring(expanded ? 1 : 0, still, { stiffness: 360, damping: 28 });
  const count = items.length;
  const go = (i: number) => onChange(clamp(i, 0, count - 1), false);
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') go(index - 1);
    else if (e.key === 'ArrowRight') go(index + 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(count - 1);
    else if (e.key === 'ArrowUp') onChange(index, true);
    else if (e.key === 'ArrowDown' || e.key === 'Escape') onChange(index, false);
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      const horiz = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!horiz && !el.matches(':focus-within')) return;
      const d = horiz ? e.deltaX : e.deltaY;
      const next = index + Math.sign(d);
      if (next < 0 || next >= count) return;
      e.preventDefault();
      const elapsed = e.timeStamp - lastWheel.current;
      lastWheel.current = e.timeStamp;
      if (elapsed > 160) onChange(next, false);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [count, index, onChange]);
  useEffect(() => {
    const el = box.current;
    if (el?.matches(':focus-within')) el.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus({ preventScroll: true });
  }, [index]);
  const cancel = () => { drag.current.id = -1; setPan({ x: 0, y: 0 }); };
  if (!count) return null;
  return (
    <div role="group" aria-label={label} className="ui-deck">
      <div ref={box} className="ui-deck-rail" onKeyDown={keys}>
        {items.map(({ title, meta, progress }, i) => {
          const active = index === i;
          const d = i - slide.v;
          const y = active ? clamp(lift.v - pan.y / 78, 0, 1.06) : 0;
          return (
            <button key={i} type="button" aria-label={title + ', ' + progress + '%'} aria-expanded={active && expanded}
              aria-current={active} tabIndex={active ? 0 : -1}
              style={{ transform: 'translateX(calc(' + d * 108 + '% + ' + pan.x + 'px)) scale(' + (1 - Math.min(1, Math.abs(d)) * .1) + ')' }}
              onPointerDown={e => {
                if (!e.isPrimary || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
              }}
              onPointerMove={e => {
                const p = drag.current;
                if (p.id !== e.pointerId) return;
                const dx = e.clientX - p.x, dy = e.clientY - p.y;
                setPan(Math.abs(dx) > Math.abs(dy) ? { x: clamp(dx, -220, 220), y: 0 } : { x: 0, y: dy });
              }}
              onPointerUp={e => {
                if (drag.current.id !== e.pointerId) return;
                const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
                if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy)) go(index - Math.sign(dx));
                else onChange(i, Math.abs(dy) > 18 ? dy < 0 : !(active && expanded));
                cancel();
              }}
              onPointerCancel={cancel} onClick={e => { if (!e.detail) onChange(i, !(active && expanded)); }}>
              <span className="ui-deck-sheet" style={{ transform: 'translateY(' + (-y * 81) + 'px)' }}>
                <strong>{progress}%</strong>
                <span><i style={{ width: progress + '%' }} /></span>
              </span>
              <span className="ui-deck-face"><small>{meta}</small><strong>{title}</strong>
                <span aria-hidden>{active && expanded ? '↓' : '↑'}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="ui-deck-nav">
        <IconButton tone="action" icon="arrow_back" label="Previous folder" disabled={!index} onClick={() => go(index - 1)} />
        <span aria-live="polite">{items[index].title} · {index + 1} / {count}</span>
        <IconButton tone="action" icon="arrow_forward" label="Next folder" disabled={index === count - 1} onClick={() => go(index + 1)} />
      </div>
    </div>
  );
}
