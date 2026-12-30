// Single cards that move: one that flips, one that leans towards the pointer, one whose cover slides in from the side the
// pointer came from, and one that grows into its detail. Each wraps real children; the maths is in ../../motion/cards.ts.
import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { cx } from '../cx';
import { Icon } from '../Icon';
import { edgeOf, edgeStep, layerShift, TILT, tiltOf, type Edge } from '../../motion/cards';
import { useSpring } from '../../motion/hooks';
import { clamp, lerp, part, type Scene } from '../../motion/scene';
import { SceneView, useStill, type FrameProps } from './Scene';
import './cards.css';

/** The Card look (../Card.tsx) with the thicker bottom of a card you can touch. */
export const face = 'rounded-(--card-radius) border-2 border-b-4 border-line bg-surface';
/** A card whose children are its whole face (a drawn ticket, a postcard): only the corners and a soft lifted shadow. */
const bareFace = 'ui-card-bare rounded-(--card-radius)';
const ring = 'outline-offset-2 outline-brand-ink focus-visible:outline-3';

/** A card with two sides; pressing it turns it over. `label` names it for screen readers ("Sodium flashcard"). `bare`
 *  when each side is a finished picture, such as a postcard. */
export function FlipCard({ front, back, label, bare, className }: { front: ReactNode; back: ReactNode; label: string; bare?: boolean; className?: string }) {
  const still = useStill();
  const [flipped, setFlipped] = useState(false);
  const k = useSpring(flipped ? 1 : 0, still, { stiffness: 260, damping: 20 });
  const side = (content: ReactNode, turned: boolean) => (
    <div aria-hidden={turned !== flipped} className={cx(bare ? bareFace : face, 'col-start-1 row-start-1 flex flex-col overflow-hidden [backface-visibility:hidden]', !bare && 'p-5')}
      style={{ transform: `rotateY(${turned ? 180 : 0}deg)` }}>{content}</div>
  );
  return (
    <button type="button" aria-pressed={flipped} aria-label={`${label}, ${flipped ? 'back' : 'front'}`} onClick={() => setFlipped(!flipped)}
      className={cx('block w-full cursor-pointer rounded-(--card-radius) text-left [perspective:900px]', ring, className)}>
      {/* Halfway over the card lifts off the table: smaller, and higher with a wider shadow on bare cards. */}
      <div className="grid [transform-style:preserve-3d]" style={{ transform: `translateY(${-Math.sin(clamp(k.v) * Math.PI) * 14}px) rotateY(${k.v * 180}deg) rotateZ(${Math.sin(clamp(k.v) * Math.PI) * -4}deg) scale(${1 - Math.sin(clamp(k.v) * Math.PI) * 0.06})` }}>
        {side(front, false)}
        {side(back, true)}
      </div>
    </button>
  );
}

const Lean = createContext({ rx: 0, ry: 0 });
/** A card that leans towards the pointer while its <TiltLayer>s float above it, deeper ones further, and a light glides
 *  over it from the side it dips away from. A picture, not a control: put buttons beside it, or the card in a button.
 *  `bare` when the children are the card's whole face (a <TiltScene>). */
export function TiltCard({ children, bare, className, style }: { children: ReactNode; bare?: boolean; className?: string; style?: CSSProperties }) {
  const still = useStill();
  const [aim, setAim] = useState({ rx: 0, ry: 0 });
  const rx = useSpring(aim.rx, still, { stiffness: 180, damping: 16 });
  const ry = useSpring(aim.ry, still, { stiffness: 180, damping: 16 });
  const near = useSpring(aim.rx || aim.ry ? 1 : 0, still, { stiffness: 300, damping: 22 });
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setAim(tiltOf(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1));
  };
  const lean = { rx: still ? 0 : rx.v, ry: still ? 0 : ry.v };
  const lift = still ? 0 : near.v;
  return (
    <div onPointerMove={move} onPointerLeave={() => setAim({ rx: 0, ry: 0 })} onPointerCancel={() => setAim({ rx: 0, ry: 0 })} className="touch-pan-y [perspective:800px]">
      <div className={cx(bare ? bareFace : face, 'relative overflow-hidden', className)}
        style={{ ...style, transform: `rotateX(${lean.rx}deg) rotateY(${lean.ry}deg) translateY(${-lift * 6}px)`, transformStyle: 'preserve-3d', ['--lift' as string]: lift }}>
        <Lean.Provider value={lean}>{children}</Lean.Provider>
        <div aria-hidden className="ui-glare" style={{ ['--gx' as string]: `${50 + (lean.ry / TILT) * 45}%`, ['--gy' as string]: `${50 - (lean.rx / TILT) * 45}%`, opacity: lift }} />
      </div>
    </div>
  );
}
/** A layer of a TiltCard. `depth` 0 stays on the card, 1 floats furthest. */
export function TiltLayer({ depth, children, className }: { depth: number; children: ReactNode; className?: string }) {
  const { rx, ry } = useContext(Lean);
  const s = layerShift(rx, ry, depth);
  return <div className={className} style={{ transform: `translate(${s.x}px, ${s.y}px)` }}>{children}</div>;
}
/** A collector's print card that leans: its artwork on a foil plate, the title and a serial mark at three depths.
 *  `finish` is the card stock: graphite, pearl or night. */
export function EditionCard({ title, note, mark, art, finish = 'graphite' }: { title: string; note: string; mark: string; art: ReactNode; finish?: 'graphite' | 'pearl' | 'night' }) {
  return <TiltCard className={'ui-edition ui-edition-' + finish}>
    <TiltLayer depth={0.26} className="ui-edition-foil">{art}</TiltLayer>
    <TiltLayer depth={0.65} className="ui-edition-copy"><strong>{title}</strong><small>{note}</small></TiltLayer>
    <TiltLayer depth={1} className="ui-edition-mark"><span>{mark}</span><i /></TiltLayer>
  </TiltCard>;
}
/** A drawn card face that follows its TiltCard's lean: the scene reads it as `v` (across) and `over` (down), -1 to 1. */
export function TiltScene({ scene, frame, className }: { scene: Scene; frame?: FrameProps; className?: string }) {
  const { rx, ry } = useContext(Lean);
  return <SceneView scene={scene} frame={{ ...frame, v: ry / TILT, over: -rx / TILT }} className={cx('block w-full', className)} />;
}

const PEEK = 10;
/** A card whose `cover` slides in from the edge the pointer entered and leaves by the edge it left. A touch or Enter
 *  toggles it (from the touched edge, or the bottom). `label` names what the cover shows ("Show iron's facts"). `bare`
 *  when both are finished pictures; otherwise a strip of the cover shows at rest, so the card looks like it opens. */
export function RevealCard({ children, cover, label, bare, className }: { children: ReactNode; cover: ReactNode; label: string; bare?: boolean; className?: string }) {
  const still = useStill();
  // `held`: a tap keeps it open until the next tap, even when the pointer leaves.
  const [s, setS] = useState<{ open: boolean; edge: Edge; held: boolean }>({ open: false, edge: 'bottom', held: false });
  const k = useSpring(s.open ? 1 : 0, still, { stiffness: 340, damping: 30 });
  const at = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return edgeOf(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
  };
  const [dx, dy] = edgeStep(s.edge);
  const off = (d: number) => `calc(${d * (1 - k.v) * (bare ? 101 : 100)}% - ${bare ? 0 : d * (1 - k.v) * PEEK}px)`;
  return (
    <button type="button" aria-pressed={s.open} aria-label={label}
      onPointerDown={(e) => { if (e.pointerType !== 'mouse') setS({ open: !s.held, edge: at(e), held: !s.held }); }}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse' && !s.held) setS({ ...s, open: true, edge: at(e) }); }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse' && !s.held) setS({ ...s, open: false, edge: at(e) }); }}
      onClick={(e) => {
        if (e.detail === 0) setS({ open: !s.held, edge: 'bottom', held: !s.held });
        // A mouse click pins it open, or lets it go (it stays open while the pointer is over it).
        else if (!(e.nativeEvent as globalThis.PointerEvent).pointerType || (e.nativeEvent as globalThis.PointerEvent).pointerType === 'mouse') setS({ ...s, open: true, held: !s.held });
      }}
      className={cx(bare ? bareFace : face, 'relative block w-full cursor-pointer overflow-hidden p-0 text-left', ring, className)}>
      {children}
      <div aria-hidden={!s.open} className="absolute inset-0" style={{ transform: `translate(${off(dx)}, ${off(dy)})` }}>{cover}</div>
    </button>
  );
}

const THUMB = 72;
const BANNER = 150;
/** A card that grows into its detail and back. The `cover` picture is shared: a thumbnail beside the title when closed,
 *  a banner over it when open. Esc closes it. */
export function ExpandCard({ cover, title, meta, children, className }: { cover: ReactNode; title: ReactNode; meta?: ReactNode; children: ReactNode; className?: string }) {
  const still = useStill();
  const id = useId();
  const [open, setOpen] = useState(false);
  const k = useSpring(open ? 1 : 0, still, { stiffness: 260, damping: 24 });
  const box = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 320, head: 44, body: 0 });
  useEffect(() => {
    const o = new ResizeObserver(() => setSize({ w: box.current?.clientWidth ?? 320, head: head.current?.offsetHeight ?? 44, body: body.current?.offsetHeight ?? 0 }));
    for (const el of [box.current, head.current, body.current]) if (el) o.observe(el);
    return () => o.disconnect();
  }, []);
  const v = Math.max(0, k.v);
  const pad = 16;
  const inner = size.w - 2 * pad;
  const closedH = Math.max(THUMB, size.head) + 2 * pad;
  const openH = pad + BANNER + 12 + size.head + 12 + size.body + pad;
  const escape = (e: KeyboardEvent) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } };
  return (
    <div ref={box} onKeyDown={escape} className={cx(face, 'relative overflow-hidden', className)} style={{ height: lerp(closedH, openH, v) }}>
      <div aria-hidden className="absolute overflow-hidden rounded-12 bg-track"
        style={{ left: pad, top: pad, width: lerp(THUMB, inner, v), height: lerp(THUMB, BANNER, v) }}>
        {/* The banner itself, scaled to fill the thumbnail, so the small picture is the same picture. */}
        <div className="absolute top-1/2 left-1/2" style={{ width: inner, height: BANNER, translate: '-50% -50%', scale: String(Math.max(lerp(THUMB, inner, v) / inner, lerp(THUMB, BANNER, v) / BANNER)) }}>{cover}</div>
      </div>
      <div ref={head} className="absolute flex items-start gap-2"
        style={{ left: lerp(pad + THUMB + 12, pad, v), top: lerp(pad + Math.max(0, (THUMB - size.head) / 2), pad + BANNER + 12, v), width: lerp(inner - THUMB - 12, inner, v) }}>
        <div className="min-w-0 flex-1">
          <h3 id={`${id}-t`} className="text-16 font-bold">{title}</h3>
          {meta && <p className="text-14 text-ink-2">{meta}</p>}
        </div>
        <span className="flex text-muted" style={{ transform: `rotate(${v * 180}deg)` }}><Icon name="keyboard_arrow_down" className="text-24" /></span>
      </div>
      {/* The whole card is the button; it sits under the detail so the detail's own controls still work. */}
      <button type="button" aria-expanded={open} aria-controls={id} aria-labelledby={`${id}-t`} onClick={() => setOpen(!open)}
        className={cx('absolute inset-x-0 top-0 cursor-pointer rounded-(--card-radius) bg-transparent', ring)} style={{ height: open ? openH - size.body - pad : closedH }} />
      <div ref={body} id={id} inert={!open} className="absolute" style={{ left: pad, width: inner, top: pad + BANNER + 12 + size.head + 12, opacity: part(v, 0.45, 1) }}>
        {children}
      </div>
    </div>
  );
}
