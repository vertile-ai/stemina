import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useOnce, useSpring } from '../../motion/hooks';
import { finishes, pin } from '../../motion/motifs';
import { SceneView, useStill } from './Scene';
import { play } from './sound';
import './art-tile.css';

export type TileStyle = keyof typeof finishes;

/** Selectable artwork: each finish shows an object made of its material, which does something in character when it is
 *  selected. All finishes share the same focus and pressed states. */
export function ArtTile({ style, active, onChange, children }: {
  style: TileStyle; active: boolean; onChange: (on: boolean) => void; children: ReactNode;
}) {
  const still = useStill();
  const k = useSpring(active ? 1 : 0, still, { stiffness: 300, damping: 14 });
  // Each new selection restarts the motif's own moment.
  const [run, setRun] = useState(active ? 1 : 0);
  const was = useRef(active);
  useEffect(() => {
    if (active && !was.current) setRun((r) => r + 1);
    was.current = active;
  }, [active]);
  const p = useOnce(active ? run : 0, 1200, still);
  return <button type="button" className="ui-art-tile" data-finish={style} aria-pressed={active} onClick={() => { if (!active) play('click'); onChange(!active); }}>
    <span>{children}</span>
    <SceneView scene={finishes[style]} frame={{ v: k.v, press: p }} className="ui-art-motif" />
    <b aria-hidden>{active ? '✓' : '+'}</b>
  </button>;
}
/** A three-panel print. The outside panels hinge towards the centre. */
export function FoldCard({ label, panels, open, onChange }: {
  label: string; panels: [ReactNode, ReactNode, ReactNode]; open: boolean; onChange: (expanded: boolean) => void;
}) {
  return <button type="button" className="ui-fold-card" aria-label={label} aria-expanded={open} onClick={() => onChange(!open)}>
    {panels.map((panel, i) => <span key={i}>{panel}</span>)}
  </button>;
}

/** An enamel pin: press it and its needle goes into the cloth with a small bounce (`motifs.pin`). `children` is the word on it. */
export function PressBadge({ label, pressed, onChange, children }: {
  label: string; pressed: boolean; onChange: (pressed: boolean) => void; children: string;
}) {
  const still = useStill();
  const [down, setDown] = useState(false);
  const k = useSpring(pressed ? 1 : 0, still, { stiffness: 420, damping: 13 });
  const d = useSpring(down ? 1 : 0, still, { stiffness: 600, damping: 30 });
  return <button type="button" className="ui-press-badge" aria-label={label} aria-pressed={pressed}
    onPointerDown={() => setDown(true)} onPointerUp={() => setDown(false)} onPointerLeave={() => setDown(false)}
    onClick={() => { if (!pressed) play(pin.sound ?? 'clunk'); onChange(!pressed); }}>
    <SceneView scene={pin} frame={{ v: k.v, press: d.v, text: children }} className="block" />
  </button>;
}
/** Tall panels side by side: the open one grows to show its picture and the rest narrow to a coloured spine. */
export function SwatchPanels({ label, items, value, onChange }: {
  label: string; items: { name: string; color: string; preview: ReactNode; note?: string }[]; value: number; onChange: (i: number) => void;
}) {
  return <div className="ui-swatches" role="group" aria-label={label}>
    {items.map(({ name, color, preview, note }, i) =>
      <button type="button" key={name} aria-label={name} aria-pressed={value === i}
        onClick={() => { if (value !== i) play('tick'); onChange(i); }} style={{ background: color }}>
        <span className="ui-swatch-pic" aria-hidden>{preview}</span>
        <span className="ui-swatch-no" aria-hidden>{String(i + 1).padStart(2, '0')}</span>
        <span className="ui-swatch-spine" aria-hidden>{name}</span>
        <span className="ui-swatch-foot" aria-hidden><strong>{name}</strong>{note && <small>{note}</small>}</span>
      </button>)}
  </div>;
}
