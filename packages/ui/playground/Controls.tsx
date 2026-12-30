import { useState } from 'react';
import { knobs, sliders, switches, volumes } from '../src/motion';
import { Button } from '../src/web';
import { Knob, RangeSlider, Slider, SwitchArt } from '../src/web/motion';
import { sample, type Collection } from './example';

function ExhibitSwitch({ look, name, initial }: { look: switches.SwitchLook; name: string; initial: boolean }) {
  const [on, set] = useState(initial);
  return <SwitchArt look={look} checked={on} label={name} onChange={set} />;
}
const art = (ids: string, name: string, look: switches.SwitchLook, initial = false) =>
  sample(ids, name, <ExhibitSwitch look={look} name={name} initial={initial} />, look.pull ? 'Pull the cord' : 'Tap or slide', look.stage);

const F_STOPS = [16, 11, 8, 5.6, 4, 2.8, 2, 1.4];
/** A small outlined pill under the object, so the button never competes with it. */
const pill = 'pg-pill';
function Dial({ name, look, min = 0, max = 100, step = 1, format = String }: {
  name: string; look: knobs.KnobLook; min?: number; max?: number; step?: number; format?: (n: number) => string;
}) {
  const [n, set] = useState(min + Math.round((max - min) * .56 / step) * step);
  const [playing, play] = useState(false);
  return <div className="pg-stack">
    <Knob bare label={name} look={look} min={min} max={max} value={n} onChange={set} step={step} format={format}
      fling={look === knobs.flywheel} playing={playing || look === knobs.amplifier || look === knobs.burner} />
    {look === knobs.vinyl && <Button variant="quiet" size="sm" className={pill} onClick={() => play(!playing)}>{playing ? 'Pause' : 'Spin'}</Button>}
    {look === knobs.windup && <Button variant="quiet" size="sm" className={pill} onClick={() => set(n >= max ? 0 : n + step)}>{n === max ? 'Release' : 'Wind'}</Button>}
  </div>;
}

const dial = (id: string, name: string, look: knobs.KnobLook, opts: { min?: number; max?: number; step?: number; format?: (n: number) => string } = {}) =>
  sample(id, name, <Dial {...{ name, look, ...opts }} />, look === knobs.flywheel ? 'Flick to spin' : 'Turn or drag up', look.stage);
const unit = (u: string) => (v: number) => v + u;

function Slide({ name, look, min, max, unit, step, names }: {
  name: string; look: sliders.SliderLook; min: number; max: number; step: number; unit: string; names?: string[];
}) {
  const [n, set] = useState(min + Math.round((max - min) * .55 / step) * step);
  const [muted, mute] = useState(false);
  return <div className="relative">
    <Slider bare label={name} look={look} min={min} max={max} step={step} value={muted ? 0 : n}
      format={v => names ? names[v] : (v > 0 && min < 0 ? '+' : '') + v + unit} onChange={v => { mute(false); set(v); }} />
    {/* The grille's mute key is drawn on the speaker; this real button lies over it. */}
    {look === volumes.grille && <button type="button" aria-label="Mute" aria-pressed={muted} onClick={() => mute(!muted)}
      className="absolute z-10 cursor-pointer rounded-12 border-0 bg-transparent outline-offset-2 outline-brand-ink focus-visible:outline-3"
      style={{ left: 4, top: 110, width: 44, height: 44 }} />}
  </div>;
}
// The scene is the stage's hero: its own background comes from the look.
const slide = (id: string, name: string, look: sliders.SliderLook, min = 0, max = 100, unit = '%', step = 1, names?: string[]) =>
  sample(id, name, <Slide {...{ name, look, min, max, unit, step, names }} />, '', look.stage);
const ZOOM = ['0.5×', '1×', '1.5×', '2×', '3×'];
function Range() {
  const [value, set] = useState<[number, number]>([20, 75]);
  return <RangeSlider bare look={sliders.band} label="Price range" min={0} max={100} value={value} onChange={set} format={v => '$' + v} />;
}
export const controls: Collection = {
  Switches: [
    art('26-switch-sky 16-geo-switch', 'Day & night', switches.sky),
    art('26-switch-metal', 'Metal lever', switches.metal),
    art('26-switch-jelly', 'Jelly', switches.jelly),
    art('26-switch-glass 32-glow-switches', 'Glass lens', switches.glass, true),
    art('26-switch-lamp 15-lamp-switch', 'Pull lamp', switches.lamp, true),
    art('26-switch-apple', 'Classic', switches.classic, true),
    art('26-switch-brutal 20-brut-switch', 'Block', switches.block),
    art('26-switch-pixel 18-mono-switch', 'Pixel', switches.pixel, true),
    art('26-switch-flap', 'Split flap', switches.flap),
    art('26-switch-cyber', 'Circuit', switches.circuit),
    art('17-ice-switch 10-frosted-switch', 'Ice', switches.ice, true),
    art('19-neumorph-switch 10-mixed-focus', 'Power', switches.power),
  ],
  Sliders: [
    slide('33-slider-wave 32-glow-brightness', 'Waveform', sliders.wave),
    slide('33-slider-elastic', 'Elastic band', sliders.elastic),
    slide('33-slider-lens 20-brut-slider', 'Magnifier', sliders.lens),
    slide('33-slider-mood', 'Mood', sliders.mood, 0, 10, ''),
    slide('33-slider-snap', 'Detents', sliders.detents(ZOOM), 0, ZOOM.length - 1, '', 1, ZOOM),
    slide('33-slider-temperature', 'Thermometer', sliders.heatDrop, 10, 40, ' °C'),
    slide('33-slider-daylight', 'Daylight', sliders.daylight),
    slide('33-slider-blocks', 'Blocks', sliders.blocks, 0, 10, ''),
    sample('33-slider-range 18-mono-slider', 'Two handles', <Range />, '', sliders.band.stage),
    slide('33-slider-gravity', 'Seesaw', sliders.seesaw),
    slide('07-rm09-01', 'Exposure', sliders.balance, -50, 50, ''),
    slide('07-rm09-02', 'White balance', sliders.dial, 2000, 7000, ' K', 100),
    slide('16-geo-slider', 'Stroke width', volumes.thickness, 2, 8, ' pt'),
    slide('17-ice-slider', 'Ice volume', sliders.ice),
  ],
  Knobs: [
    dial('34-knob-detent', 'Click dial', knobs.detent, { min: 1, max: 10 }),
    dial('34-knob-jelly', 'Jelly', knobs.jelly),
    dial('34-knob-aperture', 'Aperture', knobs.aperture, { max: 7, format: v => 'f/' + F_STOPS[v] }),
    dial('34-knob-gear', 'Gears', knobs.gear, { min: 1, max: 4 }),
    dial('34-knob-capsule', 'Capsule', knobs.capsule, { max: 12, format: v => (v === 12 ? 'Got one' : 12 - v + (v === 11 ? ' click to go' : ' clicks to go')) }),
    dial('34-knob-temperature', 'Temperature', knobs.temperature, { min: 16, max: 30, format: unit(' °C') }),
    dial('34-knob-amplifier', 'Amplifier', knobs.amplifier, { max: 11 }),
    dial('34-knob-flywheel', 'Flywheel', knobs.flywheel, { max: 360, format: unit('°') }),
    dial('34-knob-vinyl', 'Vinyl', knobs.vinyl, { max: 180, format: v => Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0') }),
    dial('34-knob-windup', 'Wind-up', knobs.windup, { step: 10, format: unit('%') }),
    dial('07-rm09-03', 'Straighten', knobs.level, { min: -10, max: 10, step: .5, format: v => (v > 0 ? '+' : '') + v.toFixed(1) + '°' }),
    dial('10-aluminum-light', 'Lamp brightness', knobs.lamp, { format: unit('%') }),
    dial('10-industrial-tuner', 'Station', knobs.tuner, { min: 88, max: 108, step: .1, format: v => v.toFixed(1) + ' MHz' }),
    dial('10-leather-radio', 'Wooden radio', knobs.radio, { min: 88, max: 108, step: .1, format: v => v.toFixed(1) + ' FM' }),
    dial('10-soft-tone', 'Tone', knobs.selector, { max: 2, format: v => ['Clear', 'Warm', 'Deep'][v] }),
    dial('17-ice-knob', 'Intensity', knobs.ice),
    dial('19-neumorph-slider 10-soft-volume', 'Volume', knobs.dial),
    dial('21-diffuse-dial', 'Gain', knobs.bead, { min: -12, max: 12, step: .1, format: v => (v > 0 ? '+' : '') + v.toFixed(1) + ' dB' }),
    dial('burner', 'Gas burner', knobs.burner, { step: 5, format: unit('%') }),
  ],
  Volume: [
    slide('28-volume-subwoofer', 'Subwoofer', volumes.woofer),
    slide('28-volume-braun', 'Speaker grille', volumes.grille),
    slide('28-volume-spectrum', 'Spectrum', volumes.spectrum),
    slide('28-volume-brutal', 'Loudspeaker', volumes.loud),
    slide('28-volume-string', 'Plucked string', volumes.string),
    slide('28-volume-glass', 'Glass vessel', volumes.beaker),
    slide('28-volume-dbmeter', 'Level meter', volumes.meter, -40, 6, ' dB'),
    slide('28-volume-louvers', 'Louvers', volumes.louvers),
    slide('28-volume-fader', 'Studio fader', volumes.fader),
    slide('28-volume-fork', 'Tuning fork', volumes.fork),
    slide('15-horn-slider', 'Horn', volumes.horn),
  ],
};
