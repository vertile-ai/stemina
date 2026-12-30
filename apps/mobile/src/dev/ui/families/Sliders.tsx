import { useState } from 'react';
import { sliders } from '@app/ui/motion';
import { RangeSlider, Slider } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

// The stage centres its child, so each slider stretches to the stage's width.
const wide = { alignSelf: 'stretch' } as const;
const LEVELS = ['Easy', 'Mid', 'Hard', 'Exam'];
const levels = sliders.detents(LEVELS);

export default function Sliders() {
  const [n, setN] = useState<Record<string, number>>({ pressure: 200, temperature: 450, ice: 60, volume: 60, rubber: 40, precise: 48, sure: 7, level: 2, light: 55, questions: 6, ball: 65, exposure: 10, kelvin: 4800, rate: 3 });
  const [price, setPrice] = useState<[number, number]>([20, 75]);
  const bind = (k: string) => ({ value: n[k], onChange: (v: number) => setN((s) => ({ ...s, [k]: v })), style: wide });
  const pct = (v: number) => `${v}%`;
  return (
    <Family name="Sliders">
      <Demo name="sliders.drop" use="Any value. The default."><Slider {...bind('pressure')} label="Pressure" min={50} max={300} step={10} format={(v) => `${v} atm`} /></Demo>
      <Demo name="sliders.heatDrop" use="Temperature." stage={sliders.heatDrop.stage}><Slider {...bind('temperature')} look={sliders.heatDrop} bare label="Temperature" min={200} max={700} step={25} format={(v) => `${v} °C`} /></Demo>
      <Demo name="sliders.ice" use="Volume on a frosted slab." stage={sliders.ice.stage}><Slider {...bind('ice')} look={sliders.ice} bare label="Volume" min={0} max={100} /></Demo>
      <Demo name="sliders.wave" use="Volume or brightness." stage={sliders.wave.stage}><Slider {...bind('volume')} look={sliders.wave} bare label="Volume" min={0} max={100} format={pct} /></Demo>
      <Demo name="sliders.elastic" use="Play." stage={sliders.elastic.stage}><Slider {...bind('rubber')} look={sliders.elastic} bare label="Stretch" min={0} max={100} format={pct} /></Demo>
      <Demo name="sliders.lens" use="Precise readings, 0 to 100." stage={sliders.lens.stage}><Slider {...bind('precise')} look={sliders.lens} bare label="Volume" min={0} max={100} format={pct} /></Demo>
      <Demo name="sliders.mood" use="How sure are you?" stage={sliders.mood.stage}><Slider {...bind('sure')} look={sliders.mood} bare label="How sure are you?" min={0} max={10} /></Demo>
      <Demo name="sliders.detents" use="A few named choices." stage={sliders.snap.stage}><Slider {...bind('level')} look={levels} bare label="Difficulty" min={0} max={LEVELS.length - 1} format={(v) => LEVELS[v]} /></Demo>
      <Demo name="sliders.daylight" use="Brightness." stage={sliders.daylight.stage}><Slider {...bind('light')} look={sliders.daylight} bare label="Brightness" min={0} max={100} format={pct} /></Demo>
      <Demo name="sliders.blocks" use="Few steps." stage={sliders.blocks.stage}><Slider {...bind('questions')} look={sliders.blocks} bare label="Questions" min={0} max={10} /></Demo>
      <Demo name="sliders.band" use="A range." stage={sliders.band.stage}><RangeSlider value={price} onChange={setPrice} bare label="Price range" min={0} max={100} format={(v) => `$${v}`} style={wide} /></Demo>
      <Demo name="sliders.seesaw" use="Balance." stage={sliders.seesaw.stage}><Slider {...bind('ball')} look={sliders.seesaw} bare label="Balance" min={0} max={100} format={pct} /></Demo>
      <Demo name="sliders.balance" use="Either way from zero." stage={sliders.balance.stage}><Slider {...bind('exposure')} look={sliders.balance} bare label="Exposure" min={-50} max={50} format={(v) => `${v > 0 ? '+' : ''}${v}`} /></Demo>
      <Demo name="sliders.dial" use="Long ranges." stage={sliders.dial.stage}><Slider {...bind('kelvin')} look={sliders.dial} bare label="White balance" min={2000} max={7000} step={100} format={(v) => `${v} K`} /></Demo>
      <Demo name="sliders.stars" use="Rating."><Slider {...bind('rate')} look={sliders.stars} label="Rating" min={1} max={5} format={(v) => `${v} of 5`} /></Demo>
    </Family>
  );
}
