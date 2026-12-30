import { useEffect, useState } from 'react';
import { quantities, switches } from '../src/motion';
import { Quantity, Stage, SwitchArt, useStill } from '../src/web/motion';

const icons = {
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  close: 'm6 6 12 12M6 18 18 6',
  back: 'm14.5 5-7 7 7 7',
  next: 'm9.5 5 7 7-7 7',
  reset: 'M4 5v6h6M4 11a8.1 8.1 0 1 1 1.3 5.5',
  replay: 'M6 4.5v15l13-7.5z',
  stop: 'M8 5v14M16 5v14',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  silent: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5m0-5-5 5',
};
export function Tool({ icon, label, onClick, text = false }: {
  icon: keyof typeof icons; label: string; onClick: () => void; text?: boolean;
}) {
  return <button className="pg-tool" type="button" aria-label={label} title={label} onClick={onClick}>
    <svg aria-hidden width="19" height="19" viewBox="0 0 24 24" fill={icon === 'replay' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round">
      <path d={icons[icon]} />
    </svg>{text && label}
  </button>;
}

type Feature = { id: string; name: string; hint: string; rest: number; steps: number[] } &
  ({ look: quantities.QuantityLook } | { finish: switches.SwitchLook });
const features: Feature[] = [
  { id:'38-count-flip', name:'Split flap', hint:'Press + to flip both digits from 09 to 10.', look:quantities.flip, rest:9, steps:[9,10,11,10,9] },
  { id:'26-switch-sky 16-geo-switch', name:'Day & night', hint:'Slide the sun across the sky.', finish:switches.sky, rest:0, steps:[0,1,0] },
  { id:'38-count-drop', name:'Droplet', hint:'Tap either side to send a drop across.', look:quantities.drop, rest:4, steps:[4,5,6,5,4] },
  { id:'26-switch-metal', name:'Metal lever', hint:'Flick the lever to light the indicator.', finish:switches.metal, rest:0, steps:[0,1,0] },
  { id:'38-count-matrix', name:'Dot matrix', hint:'Tap − to watch the lights change row by row.', look:quantities.matrix, rest:14, steps:[14,13,12,13,14] },
  { id:'38-count-stack', name:'Paper stack', hint:'Add a card or lift one off the stack.', look:quantities.stack, rest:3, steps:[3,4,5,4,3] },
];

function Machine({ entry }: { entry: Feature }) {
  const still = useStill();
  const [value, set] = useState(entry.rest);
  const [frame, seek] = useState<number | null>(still ? null : 0);
  const [paused, pause] = useState(false);
  const playing = !still && !paused && frame !== null;
  const change = (v: number) => { seek(null); pause(false); set(v); };
  useEffect(() => {
    if (!playing || frame === null) return;
    const id = window.setTimeout(() => {
      const next = frame + 1;
      set(entry.steps[next]);
      seek(next === entry.steps.length - 1 ? null : next);
    }, 'finish' in entry || frame === 0 ? 980 : 670);
    return () => clearTimeout(id);
  }, [entry, frame, playing]);
  function toggle() {
    if (still) { change(value === entry.rest ? entry.steps[1] : entry.rest); return; }
    if (frame === null) { set(entry.steps[0]); seek(0); pause(false); }
    else pause(!paused);
  }
  // The night sky darkens the whole room, so the caption takes the dark look's colours.
  const look = 'finish' in entry ? entry.finish.stage! : entry.look.stage;
  const stage = 'finish' in entry && entry.finish === switches.sky && value ? { ...look, dark: true } : look;
  return <Stage look={stage} className="pg-feature">
    <div className="pg-object" onPointerDownCapture={() => seek(null)}>
      {'finish' in entry
        ? <SwitchArt checked={!!value} label={entry.name} onChange={v => change(Number(v))} look={entry.finish} />
        : <Quantity value={value} onChange={change} label={entry.name} look={entry.look} />}
    </div>
    <div className="pg-caption">
      <div><h2>{entry.name}</h2><p>{entry.hint}</p></div>
      <Tool icon="reset" label="Reset" onClick={() => change(entry.rest)} />
      <Tool icon={playing ? 'stop' : 'replay'} label={still ? 'Step' : playing ? 'Pause' : frame === null ? 'Replay' : 'Resume'} text onClick={toggle} />
    </div>
  </Stage>;
}

export function Featured({ expand }: { expand: (id: string) => void }) {
  const [index, select] = useState(0);
  const entry = features[index];
  return <section className="pg-showcase" aria-label="Featured interactions">
    <div className="pg-player-tools">
      <a href={'finish' in entry ? '#Switches' : '#Counters'}>{'finish' in entry ? 'Switches' : 'Counters'} ↗</a>
      <Tool label="Previous feature" icon="back" onClick={() => select((index + features.length - 1) % features.length)} />
      <span>{String(index + 1).padStart(2,'0')} / {String(features.length).padStart(2,'0')}</span>
      <Tool label="Next feature" icon="next" onClick={() => select((index + 1) % features.length)} />
      <Tool label={'Expand ' + entry.name} icon="expand" onClick={() => expand(entry.id)} />
    </div>
    <Machine key={entry.id} entry={entry} />
  </section>;
}
