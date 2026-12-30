import { useState } from 'react';
import { knobs } from '@app/ui/motion';
import { Knob } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

const F_STOPS = [16, 11, 8, 5.6, 4, 2.8, 2, 1.4];
const signed = (unit: string) => (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}${unit}`;

export default function Knobs() {
  const [n, setN] = useState<Record<string, number>>({ volume: 60, intensity: 64, level: 5, stiffness: 40, aperture: 3, gear: 2, handle: 4, temperature: 21, gain: 6, angle: 90, position: 42, wind: 40, tilt: 3, light: 62, gas: 50, station: 97.8, fm: 94.8, db: 6, tone: 1 });
  const bind = (k: string) => ({ value: n[k], onChange: (v: number) => setN((s) => ({ ...s, [k]: v })) });
  return (
    <Family name="Knobs">
      <Demo name="knobs.dial" use="Volume and any 0 to 100. The default." stage={knobs.dial.stage}><Knob {...bind('volume')} label="Volume" min={0} max={100} /></Demo>
      <Demo name="knobs.ice" use="An intensity." stage={knobs.ice.stage}><Knob {...bind('intensity')} look={knobs.ice} label="Intensity" min={0} max={100} /></Demo>
      <Demo name="knobs.detent" use="A few levels that click." stage={knobs.detent.stage}><Knob {...bind('level')} look={knobs.detent} label="Level" min={1} max={10} /></Demo>
      <Demo name="knobs.jelly" use="Playful amounts." stage={knobs.jelly.stage}><Knob {...bind('stiffness')} look={knobs.jelly} label="Bounciness" min={0} max={100} format={(v) => `${v} %`} /></Demo>
      <Demo name="knobs.aperture" use="How much light gets in." stage={knobs.aperture.stage}><Knob {...bind('aperture')} look={knobs.aperture} label="Aperture" min={0} max={7} format={(v) => `f/${F_STOPS[v]}`} /></Demo>
      <Demo name="knobs.gear" use="Fixed settings with hard stops." stage={knobs.gear.stage}><Knob {...bind('gear')} look={knobs.gear} label="Gear" min={1} max={4} /></Demo>
      <Demo name="knobs.capsule" use="Turn to reveal." stage={knobs.capsule.stage}><Knob {...bind('handle')} look={knobs.capsule} label="Handle" min={0} max={12} format={(v) => (v === 12 ? 'Got one' : `${12 - v} ${v === 11 ? 'click' : 'clicks'} to go`)} /></Demo>
      <Demo name="knobs.temperature" use="Temperature." stage={knobs.temperature.stage}><Knob {...bind('temperature')} look={knobs.temperature} label="Temperature" min={16} max={30} format={(v) => `${v} °C`} /></Demo>
      <Demo name="knobs.amplifier" use="Loudness." stage={knobs.amplifier.stage}><Knob {...bind('gain')} look={knobs.amplifier} playing label="Gain" min={0} max={11} /></Demo>
      <Demo name="knobs.flywheel" use="Angles. Flick it." stage={knobs.flywheel.stage}><Knob {...bind('angle')} look={knobs.flywheel} fling label="Angle" min={0} max={360} format={(v) => `${v}°`} /></Demo>
      <Demo name="knobs.vinyl" use="A place in a recording." stage={knobs.vinyl.stage}><Knob {...bind('position')} look={knobs.vinyl} playing label="Position" min={0} max={180} format={(v) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`} /></Demo>
      <Demo name="knobs.windup" use="Charging up." stage={knobs.windup.stage}><Knob {...bind('wind')} look={knobs.windup} label="Wound" min={0} max={100} step={10} format={(v) => `${v} %`} /></Demo>
      <Demo name="knobs.level" use="Straightening an angle." stage={knobs.level.stage}><Knob {...bind('tilt')} look={knobs.level} label="Tilt" min={-10} max={10} step={0.5} format={signed('°')} /></Demo>
      <Demo name="knobs.lamp" use="Brightness." stage={knobs.lamp.stage}><Knob {...bind('light')} look={knobs.lamp} label="Brightness" min={0} max={100} format={(v) => `${v}%`} /></Demo>
      <Demo name="knobs.burner" use="Heat." stage={knobs.burner.stage}><Knob {...bind('gas')} look={knobs.burner} playing label="Gas" min={0} max={100} step={5} format={(v) => `${v} %`} /></Demo>
      <Demo name="knobs.tuner" use="Picking along a scale." stage={knobs.tuner.stage}><Knob {...bind('station')} look={knobs.tuner} label="Station" min={88} max={108} step={0.1} format={(v) => `${v.toFixed(1)} MHz`} /></Demo>
      <Demo name="knobs.radio" use="Picking along a scale, warmly." stage={knobs.radio.stage}><Knob {...bind('fm')} look={knobs.radio} label="Frequency" min={88} max={108} step={0.1} format={(v) => `${v.toFixed(1)} FM`} /></Demo>
      <Demo name="knobs.bead" use="Either way from zero." stage={knobs.bead.stage}><Knob {...bind('db')} look={knobs.bead} label="Gain" min={-12} max={12} step={0.1} format={signed(' dB')} /></Demo>
      <Demo name="knobs.selector" use="A few named choices." stage={knobs.selector.stage}><Knob {...bind('tone')} look={knobs.selector} label="Tone" min={0} max={2} format={(v) => ['Clear', 'Warm', 'Deep'][v]} /></Demo>
    </Family>
  );
}
