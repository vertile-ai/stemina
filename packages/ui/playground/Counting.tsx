import { useState } from 'react';
import { quantities } from '../src/motion';
import { Checklist, PullDeck, Quantity } from '../src/web/motion';
import { sample } from './example';

const variants: [string, string, quantities.QuantityLook, number, string][] = [
  ['38-count-roll', 'Rolling digits', quantities.roll, 1, 'Tap or hold either side'],
  ['38-count-drop', 'Droplet', quantities.drop, 4, 'Follow the drop'],
  ['38-count-flip', 'Split flap', quantities.flip, 9, 'Try 09 to 10'],
  ['38-count-drag', 'Spring handle', quantities.drag, 10, 'Pull sideways and release'],
  ['38-count-hold', 'Accelerator', quantities.hold, 9, 'Hold either button'],
  ['38-count-rocker', 'Rocker', quantities.rocker, 2, 'Press the top or bottom'],
  ['38-count-stack', 'Paper stack', quantities.stack, 3, 'Build a stack'],
  ['38-count-matrix', 'Dot matrix', quantities.matrix, 4, 'Watch the rows change'],
  ['38-count-capsule', 'Capsule', quantities.capsule, 1, 'Go down to zero'],
  ['38-count-glass', 'Glass cursor', quantities.glassScale, 2, 'Drag or tap a mark'],
];

function Count({ look, name, start }: { look: quantities.QuantityLook; name: string; start: number }) {
  const [value, set] = useState(start);
  return <Quantity label={name} look={look} min={look.mode === 'scale' ? 1 : 0} value={value} onChange={set} />;
}

export const counters = variants.map(([id, name, look, start, hint]) =>
  sample(id, name, <Count look={look} name={name} start={start} />, hint, look.stage));

const folders = [
  { title: 'Field notes', meta: '01 / Research', progress: 96 },
  { title: 'Night garden', meta: '02 / Illustration', progress: 72 },
  { title: 'First light', meta: '03 / Photography', progress: 45 },
  { title: 'Paper samples', meta: '04 / Print', progress: 28 },
  { title: 'Summer show', meta: '05 / Exhibition', progress: 12 },
];

const milestones = ['Collect references', 'Prepare a draft', 'Review details', 'Share final files'].map(label => ({ id: label, label }));

export function Folders({ tasks = false }: { tasks?: boolean }) {
  const [selection, set] = useState({ index: 1, expanded: true });
  const [finished, update] = useState(() => folders.map((_, i) => milestones.slice(0, 4 - i).map(m => m.id)));
  const { index } = selection;
  const done = finished[index];
  const items = tasks ? folders.map((f, i) => ({ ...f, progress: finished[i].length / milestones.length * 100 })) : folders;
  const deck = <PullDeck label="Project folders" items={items} {...selection} onChange={(index, expanded) => set({ index, expanded })} />;
  if (!tasks) return deck;
  return <div className="pg-workspace">
    {deck}
    <div className="pg-stack">
      <Checklist key={index} title={items[index].title} items={milestones} done={done} onToggle={id => {
        const next = done.includes(id) ? done.filter(d => d !== id) : [...done, id];
        update(finished.map((d, i) => i === index ? next : d));
        set({ index, expanded: true });
      }} />
      <span className="sr-only" aria-live="polite">{items[index].progress}% complete</span>
    </div>
  </div>;
}
