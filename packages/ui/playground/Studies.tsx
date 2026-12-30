import { useState } from 'react';
import { cards, useSpring } from '../src/motion';
import { ArtTile, FoldCard, PressBadge, SceneView, SwatchPanels, useStill, type TileStyle } from '../src/web/motion';
import { Button } from '../src/web';
import { sample, type Collection } from './example';

const finishes: [string, string, TileStyle][] = [
  ['11-style-bauhaus', 'Bauhaus', 'bauhaus'], ['11-style-br', 'Brutalism', 'brutal'],
  ['11-style-clay', 'Clay', 'clay'], ['11-style-cyber', 'Neon', 'cyber'],
  ['11-style-ed', 'Editorial', 'editorial'], ['11-style-gl', 'Glass', 'glass'],
  ['11-style-minimal', 'Minimal', 'minimal'], ['11-style-neumorph', 'Soft', 'soft'],
  ['11-style-pixel', 'Pixel', 'pixel'], ['11-style-sketch', 'Sketch', 'sketch'],
  ['11-style-swiss', 'Swiss', 'swiss'], ['11-style-y2k', 'Chrome', 'chrome'],
];
function Tile({ name, style }: { name: string; style: TileStyle }) {
  const [active, set] = useState(false);
  return <ArtTile active={active} onChange={set} style={style}>{name}</ArtTile>;
}

function MaterialWall() {
  const [at, select] = useState(5);
  const [all, expand] = useState(false);
  return <div className="pg-stack">
    <div className="pg-wall">
      {finishes.map(([,name, style], i) => all || [0, 5, 8].includes(i)
        ? <ArtTile key={style} style={style} active={i === at} onChange={() => select(i)}>{name}</ArtTile> : null)}
    </div>
    <div className="pg-center"><Button variant="secondary" size="sm" aria-expanded={all} onClick={() => {
      if (all && ![0, 5, 8].includes(at)) select(5);
      expand(!all);
    }}>{all ? 'Show fewer' : 'All 12 finishes'}</Button></div>
    <p aria-live="polite">{finishes[at][1]} selected</p>
  </div>;
}

/** One picture cut into `n` panels: panel `i` shows its own part. */
const part = (view: cards.View, i: number, n: number, h: number) =>
  <span className="pg-cut" style={{ width: n * 100 + '%', marginLeft: -i * 100 + '%' }}><SceneView scene={cards.scenery(view, h)} className="block w-full" /></span>;
function Triptych() {
  const [open, change] = useState(true);
  return <FoldCard open={open} label="Aurora triptych" onChange={change} panels={[part('aurora', 0, 3, 160), part('aurora', 1, 3, 160), part('aurora', 2, 3, 160)]} />;
}

function Badge() {
  const [pinned, set] = useState(false);
  return <div className="pg-center"><PressBadge label="Pin poster" pressed={pinned} onChange={set}>
    {pinned ? 'PINNED' : 'PIN IT'}
  </PressBadge></div>;
}

const SECTIONS = [
  ['Gallery', 'Spring show', 'rgb(32 160 132)', 'meadow'], ['Journal', 'From the studio', 'rgb(124 92 255)', 'night'],
  ['Tickets', 'Doors at 7', 'rgb(255 200 61)', 'dusk'], ['Printing', 'Choose a finish', 'rgb(70 140 240)', 'coast'],
  ['Framing', 'Select a size', 'rgb(255 112 82)', 'aurora'],
] as const;
function Showcase() {
  const [active, set] = useState(0);
  return <SwatchPanels label="Sections" value={active} onChange={set} items={SECTIONS.map(([name, note, color, view]) =>
    ({ name, note, color, preview: <SceneView scene={cards.scenery(view, 220)} className="block w-full" /> }))} />;
}

function FinishPicker() {
  const [at, set] = useState(0);
  return <div className="pg-stack">
    <ArtTile style={finishes[at][2]} active={false} onChange={() => set((at + 1) % finishes.length)}>{finishes[at][1]}</ArtTile>
    <input aria-label="Material" type="range" min={0} max={finishes.length - 1} value={at} onChange={e => set(e.target.valueAsNumber)} />
  </div>;
}
function Panels({ paired }: { paired: boolean }) {
  const [joined, set] = useState(paired);
  return <button type="button" className="pg-pair" aria-label="Join panels" aria-pressed={joined} onClick={() => set(!joined)}>
    <span>{part('ridge', 0, 2, 175)}</span><span>{part('ridge', 1, 2, 175)}</span>
  </button>;
}
function Reading() {
  const [large, set] = useState(false);
  return <div className="pg-stack">
    <div className="pg-desk"><article className="pg-sheet" data-large={large}>
      <h3>In the hills</h3>
      <p>The path turns north at the water. Above it the pines lean into the wind, and the light comes through them in long, slow bars that move across the stones.</p>
      <p>By noon the lake is still. Somewhere below a bell rings twice, and the sound carries all the way up the valley.</p>
    </article></div>
    <div className="pg-center"><Button size="sm" variant="secondary" aria-pressed={large} onClick={() => set(!large)}>{large ? 'Compact' : 'Reading mode'}</Button></div>
  </div>;
}
const cssSize = (name: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
function Specs() {
  const still = useStill();
  const [open, set] = useState(false);
  const k = useSpring(open ? 1 : 0, still, { stiffness: 40, damping: 13 });
  const [sizes] = useState(() => [cssSize('--button-lg-height', '52'), cssSize('--button-lg-radius', '16'), cssSize('--button-lg-edge', '4')]);
  return <div className="pg-stack">
    <SceneView scene={cards.motifs.blueprint} frame={{ v: k.v, text: sizes.join(',') }} className="block w-full" />
    {open && <p className="sr-only">Height {sizes[0]}, corner radius {sizes[1]}, edge {sizes[2]}</p>}
    <div className="pg-center"><Button size="sm" variant="secondary" aria-expanded={open} onClick={() => set(!open)}>{open ? 'Hide dimensions' : 'Show dimensions'}</Button></div>
  </div>;
}
function Layers() {
  const still = useStill();
  const [gap, set] = useState(0.6);
  const k = useSpring(gap, still, { stiffness: 180, damping: 18 });
  return <div className="pg-stack">
    <SceneView scene={cards.motifs.exploded} frame={{ v: k.v }} className="block w-full" />
    <input type="range" value={gap} min={0} max={1} step={0.01} onChange={e => set(e.target.valueAsNumber)} aria-label="Layer separation" />
  </div>;
}

export const studies: Collection = {
  Materials: finishes.map(([id, name, style]) => sample(id, name, <Tile name={name} style={style} />, 'Tap to select', cards.studies[style])),
  Layouts: [
    sample('11-card-gallery-intro 11-twelve-grid', 'Material wall', <MaterialWall />, 'Expand and choose a finish', cards.studies.wall, true),
    sample('20-brut-triptych', 'Folding print', <Triptych />, 'Tap to fold', cards.studies.print),
    sample('20-brut-badge', 'Enamel pin', <Badge />, 'Press to pin', cards.studies.stripes),
    sample('20-brut-creative 20-brut-services', 'Section previews', <Showcase />, 'Open a panel', cards.studies.board, true),
    sample('10-panel-join 10-panel-split', 'Split panels', <Panels paired />, 'Tap to separate', cards.studies.slate),
    sample('10-surface-morph 11-icon-morph 14-material-sweep', 'Material picker', <FinishPicker />, 'Drag or tap', cards.studies.bench),
    sample('20-brut-type', 'Reading layout', <Reading />, '', cards.studies.reading),
    sample('20-brut-table', 'Button blueprint', <Specs />, 'Show the dimensions', cards.studies.blueprint),
    sample('20-brut-layers 14-layer-merge', 'Exploded button', <Layers />, 'Pull apart', cards.studies.mat),
  ],
};
