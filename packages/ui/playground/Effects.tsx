import { useRef, useState } from 'react';
import { celebrations, pointer, type Scene, type StageLook } from '../src/motion';
import { Button } from '../src/web';
import { CelebrationButton, PointerPad, SceneView, ScrollTimeline } from '../src/web/motion';
import { sample, type Collection } from './example';

const burst = (id: string, name: string, look: celebrations.CelebrationLook, text = 'Great', n = 0) =>
  sample(id, name, <CelebrationButton look={look} label={'Play ' + name.toLowerCase()} text={text} n={n} />, 'Press it', look.stage);
const point = (id: string, name: string, look: Scene, text = '') => sample(id, name, <PointerPad label={name} text={text} look={look} />, 'Move over it, or use arrows', look.stage);

function Timeline() {
  return <ScrollTimeline label="Scroll to change the time of day">{p => <>
    <SceneView scene={pointer.valley} frame={{ v: p }} className="block" />
    <strong className="pg-time-label">{['Day', 'Sunset', 'Night'][Math.round(p * 2)]}</strong>
  </>}</ScrollTimeline>;
}

function Wallpaper() {
  const [version, set] = useState(1);
  const [saved, done] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const download = () => {
    const svg = box.current?.querySelector('svg');
    if (!svg) return;
    const file = svg.cloneNode(true) as SVGSVGElement;
    file.setAttribute('width', '1500');
    file.setAttribute('height', String(Math.round((1500 * pointer.valley.h) / svg.viewBox.baseVal.width)));
    const link = document.createElement('a');
    link.download = 'valley.svg';
    link.href = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(file));
    link.click();
    done(true);
  };
  return <div className="pg-stack">
    <div ref={box}><SceneView scene={pointer.valley} frame={{ v: version / 2 }} className="block" /></div>
    <div className="pg-center">
      <Button size="sm" variant="secondary" onClick={() => { set((version + 1) % 3); done(false); }}>Change</Button>
      <Button size="sm" icon={saved ? 'check' : 'download'} onClick={download}>{saved ? 'Exported' : 'Export SVG'}</Button>
    </div>
  </div>;
}

// The surfaces' own rooms: a dark screening room, and black glass lit warm from below.
const cinema: StageLook = { fill: { radial: true, y: 0.3, r: 0.9, stops: ['#23262e', '#101218', '#06070a'] }, dark: true };
const backlit: StageLook = { fill: { radial: true, y: 1, r: 0.9, stops: ['#5a3418', '#1d130d', '#08070a'] }, dark: true };

export const effects: Collection = {
  Pointer: [
    point('01-rm11-01 09-scroll 25-tool-rive', 'Eye tracking', pointer.buddy),
    point('01-rm11-02', 'Soft letters', pointer.squash, 'Shape'),
    point('01-rm11-03', 'Magnifier', pointer.magnifier),
    point('09-regroup', 'Cursor swarm', pointer.swarm),
    point('09-snap', 'Alignment guides', pointer.snap),
    burst('09-draw', 'Drawing together', pointer.together, 'Lab report'),
  ],
  Surfaces: [
    point('25-tool-spline', 'Iridescent ring', pointer.iridescent),
    point('25-tool-shaders', 'Silk', pointer.silk),
    sample('25-tool-gsap 14-cut-timeline', 'Scroll timeline', <Timeline />, 'Scroll inside the frame', cinema),
    sample('32-glow-wallpaper', 'Wallpaper', <Wallpaper />, 'Save the selected scene', backlit),
  ],
  Celebrations: [
    burst('molecule', 'Molecule', celebrations.molecule, '14', 4),
    burst('confetti', 'Confetti', celebrations.confetti),
    burst('13-seed-fireworks', 'Fireworks', celebrations.fireworks),
    burst('15-stamp-check', 'Stamp', celebrations.stamp, 'Done'),
    burst('paw', 'Paw print', celebrations.paw, '10/10'),
    burst('12-elastic-stem 12-seed-spin 13-snow-to-seed 12-petal-bursts 12-petal-fall', 'Dandelion', celebrations.seeds),
    burst('13-wire-flower', 'Bloom', celebrations.bloom),
    burst('09-spark-cursors', 'Cursor sparks', celebrations.sparks),
    burst('09-signature', 'Signature', celebrations.signature, 'Well done'),
    burst('13-embers-ring 13-ribbon-ring', 'Ribbon', celebrations.ribbon, '30'),
    burst('13-petals-to-birds 14-flower-to-flock 14-flock-formations', 'Flock', celebrations.birds),
    burst('13-birds-to-snow', 'Snow globe', celebrations.snow),
    burst('crystal', 'Crystal', celebrations.crystal),
    burst('02-dust-to-mark', 'Constellation', celebrations.constellation),
    burst('02-nebula-vortex', 'Galaxy', celebrations.vortex),
    burst('02-neural-signal', 'Signal', celebrations.signal),
    burst('02-spherical-pulse', 'Pulse', celebrations.pulse),
  ],
};
