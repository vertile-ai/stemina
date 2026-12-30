import { useState } from 'react';
import { volumes } from '@app/ui/motion';
import { Slider } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

const pct = (v: number) => `${v}%`;
// The stage centres its child, so each slider stretches to the stage's width.
const wide = { alignSelf: 'stretch' } as const;

export default function Volumes() {
  const [n, setN] = useState<Record<string, number>>({ grille: 50, loud: 70, meter: -6, fader: 60, fork: 60, beaker: 40, louvers: 55, spectrum: 70, string: 50, woofer: 70, horn: 60, width: 4 });
  const bind = (k: string) => ({ value: n[k], onChange: (v: number) => setN((s) => ({ ...s, [k]: v })), style: wide, bare: true });
  return (
    <Family name="Volumes">
      <Demo name="volumes.woofer" use="Bass." stage={volumes.woofer.stage}><Slider {...bind('woofer')} look={volumes.woofer} label="Bass" min={0} max={100} format={pct} /></Demo>
      <Demo name="volumes.grille" use="Volume, with mute at zero." stage={volumes.grille.stage}><Slider {...bind('grille')} look={volumes.grille} label="Volume" min={0} max={100} format={pct} /></Demo>
      <Demo name="volumes.spectrum" use="Music volume." stage={volumes.spectrum.stage}><Slider {...bind('spectrum')} look={volumes.spectrum} label="Volume" min={0} max={100} format={pct} /></Demo>
      <Demo name="volumes.loud" use="Volume, with a stamp at the top." stage={volumes.loud.stage}><Slider {...bind('loud')} look={volumes.loud} label="Volume" min={0} max={100} format={pct} /></Demo>
      <Demo name="volumes.string" use="Pitch or volume." stage={volumes.string.stage}><Slider {...bind('string')} look={volumes.string} label="Volume" min={0} max={100} format={pct} /></Demo>
      <Demo name="volumes.beaker" use="Amounts of liquid." stage={volumes.beaker.stage}><Slider {...bind('beaker')} look={volumes.beaker} label="Volume" min={0} max={250} step={10} format={(v) => `${v} mL`} /></Demo>
      <Demo name="volumes.meter" use="Levels in decibels." stage={volumes.meter.stage}><Slider {...bind('meter')} look={volumes.meter} label="Level" min={-40} max={6} format={(v) => `${v > 0 ? '+' : ''}${v} dB`} /></Demo>
      <Demo name="volumes.louvers" use="Opening up." stage={volumes.louvers.stage}><Slider {...bind('louvers')} look={volumes.louvers} label="Open" min={0} max={100} format={pct} /></Demo>
      <Demo name="volumes.fader" use="A mixing desk." stage={volumes.fader.stage}><Slider {...bind('fader')} look={volumes.fader} label="Music" min={0} max={100} format={pct} /></Demo>
      <Demo name="volumes.fork" use="Sound in physics." stage={volumes.fork.stage}><Slider {...bind('fork')} look={volumes.fork} label="Loudness" min={0} max={100} format={pct} /></Demo>
      <Demo name="volumes.horn" use="Playful volume." stage={volumes.horn.stage}><Slider {...bind('horn')} look={volumes.horn} label="Volume" min={0} max={100} format={pct} /></Demo>
      <Demo name="volumes.thickness" use="Line width." stage={volumes.thickness.stage}><Slider {...bind('width')} look={volumes.thickness} label="Line width" min={2} max={8} format={(v) => `${v} pt`} /></Demo>
    </Family>
  );
}
