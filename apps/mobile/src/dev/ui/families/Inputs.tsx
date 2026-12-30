import { useState } from 'react';
import { View } from 'react-native';
import { inputs } from '@app/ui/motion';
import { Txt } from '@app/ui/native';
import { AddField, Checklist, CodeInput, DateStrip, Keypad, MonthCalendar, RadioChoices, SearchField, Stage, TextArea, TypingScene, WheelPicker } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

const TOPICS = [
  { id: 'eq', label: 'Equilibrium', hint: 'Chemistry' },
  { id: 'kin', label: 'Kinematics', hint: 'Physics' },
  { id: 'cal', label: 'Calculus: derivatives', hint: 'Maths' },
  { id: 'aci', label: 'Acids and bases', hint: 'Chemistry' },
  { id: 'gen', label: 'Genetics', hint: 'Biology' },
  { id: 'cir', label: 'Circuits', hint: 'Physics' },
];
const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const YEARS = Array.from({ length: 12 }, (_, i) => String(2020 + i));
const REPS = Array.from({ length: 20 }, (_, i) => String(i + 1));
const CITIES = ['Adelaide', 'Berlin', 'London', 'New York', 'Tokyo', 'Warsaw'];
const S = inputs.stages;
const KEYBOARDS = [
  ['typewriter', inputs.typewriter, 'Ink on paper; the carriage swings back on return.'],
  ['buddy', inputs.buddy, 'It types on itself and hops on return.'],
  ['companion', inputs.companion, 'The cat watches each letter. Press return.'],
  ['garden', inputs.garden, 'Every letter grows a flower.'],
  ['melody', inputs.melody, 'Letters become notes. Return plays them back.'],
  ['laser', inputs.laser, 'A beam lands each letter on the dot display.'],
] as const;

export default function Inputs() {
  const [code, setCode] = useState('6872');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState('');
  const [find, setFind] = useState('');
  const [date, setDate] = useState(() => new Date());
  const [cal, setCal] = useState(() => new Date());
  const [reps, setReps] = useState(9);
  const [city, setCity] = useState('London');
  const [wheel, setWheel] = useState([17, 10, 6]);
  const [tasks, setTasks] = useState([{ id: '1', label: 'Watch the titration video' }, { id: '2', label: 'Ten moles questions' }, { id: '3', label: 'Review yesterday’s mistakes' }]);
  const [done, setDone] = useState(['1']);
  const [shown, setShown] = useState(['Autosave']);
  const [mode, setMode] = useState('Normal');
  const [typed, setTyped] = useState<Record<string, string>>({ typewriter: 'Moles', buddy: 'moon', companion: 'meow', garden: 'grow', melody: 'beat', laser: 'BOOM' });
  const [note, setNote] = useState('Contour lines spread outward,\n');
  const [answer, setAnswer] = useState('');
  const toggle = (list: string[], set: (l: string[]) => void) => (id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const list = (labels: string[]) => labels.map((label) => ({ id: label, label }));
  return (
    <Family name="Inputs">
      <Demo name="CodeInput" use="A one-time code. The frame turns rainbow when it is full." stage={S.code}>
        <CodeInput value={code} onChange={setCode} label="Code from your email" />
      </Demo>
      <Demo name="SearchField · inputs.iceField" use="Search with results that fold away as you type." stage={S.ice}>
        <SearchField value={query} onChange={setQuery} items={TOPICS} onPick={(t) => { setPicked(t.label); setQuery(t.label); }} label="Search topics" placeholder="Search topics" look={inputs.iceField} />
        {picked ? <Txt size={14} color="ink2">Opened {picked}.</Txt> : null}
      </Demo>
      <Demo name="SearchField · inputs.brutField" use="The same search, printed." stage={S.brut}>
        <SearchField value={find} onChange={setFind} items={TOPICS} onPick={(t) => setFind(t.label)} label="Find a topic" placeholder="Find a topic" look={inputs.brutField} />
      </Demo>
      <Demo name="DateStrip" use="Pick a day: drag the cards or tap one." stage={S.week}>
        <DateStrip value={date} onChange={setDate} label="Study day" />
      </Demo>
      <Demo name="MonthCalendar · inputs.roseCard" use="A month of days, for exam dates." stage={S.month}>
        <MonthCalendar value={cal} onChange={setCal} surface={inputs.roseCard} />
      </Demo>
      <Demo name="WheelPicker · inputs.drum" use="A counter to drag." stage={S.reps}>
        <View style={{ width: 180, alignSelf: 'center' }}><WheelPicker options={REPS} value={reps} onChange={setReps} label="Repetitions" surface={inputs.drum} big /></View>
      </Demo>
      <Demo name="RadioChoices · inputs.roseBand" use="A short list; the lit band glides to the tapped row." stage={S.city}>
        <Stage look={inputs.roseCard} style={{ width: 240, alignSelf: 'center', borderRadius: 24, paddingHorizontal: 10, paddingTop: 12, paddingBottom: 18 }}>
          <RadioChoices label="City" value={city} onChange={setCity} options={list(CITIES)} band={inputs.roseBand} look={inputs.roseDot} />
        </Stage>
      </Demo>
      <Demo name="WheelPicker · inputs.tile" use="Three make a date." stage={S.wheels}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <WheelPicker options={DAYS} value={wheel[0]} onChange={(i) => setWheel((w) => [i, w[1], w[2]])} label="Day" surface={inputs.tile} />
          <WheelPicker options={MONTHS} value={wheel[1]} onChange={(i) => setWheel((w) => [w[0], i, w[2]])} label="Month" surface={inputs.tile} />
          <WheelPicker options={YEARS} value={wheel[2]} onChange={(i) => setWheel((w) => [w[0], w[1], i])} label="Year" surface={inputs.tile} />
        </View>
      </Demo>
      <Demo name="Checklist + AddField · glow" use="Today’s tasks. Rings light, text strikes through." stage={S.tasks}>
        <View style={{ gap: 12, width: '100%' }}>
          <AddField label="Add a task" placeholder="Add a task" look={inputs.glowField} onAdd={(t) => setTasks((l) => [...l, { id: String(Date.now()), label: t }])} />
          <Checklist title="Today" items={tasks.slice(-3)} done={done} onToggle={toggle(done, setDone)} look={inputs.glowTick} surface={inputs.glowCard} />
        </View>
      </Demo>
      <Demo name="Checklist + RadioChoices · clay" use="Settings on soft clay." stage={S.settings}>
        <Stage look={inputs.clayCard} style={{ flexDirection: 'row', padding: 10, paddingBottom: 16, width: '100%' }}>
          <View style={{ flex: 1 }}><Checklist title="Show" items={list(['Autosave', 'Alerts', 'Sync'])} done={shown} onToggle={toggle(shown, setShown)} look={inputs.clayBox} settings /></View>
          <View style={{ flex: 1 }}><RadioChoices label="Sound" value={mode} onChange={setMode} options={list(['Quiet', 'Normal', 'Loud'])} look={inputs.clayDot} /></View>
        </Stage>
      </Demo>
      {KEYBOARDS.map(([k, look, use]) => (
        <Demo key={k} name={`TypingScene · inputs.${k}`} use={use} stage={look.stage}>
          <TypingScene look={look} value={typed[k]} onChange={(s) => setTyped((t) => ({ ...t, [k]: s }))} label="A word" placeholder="Type here" />
        </Demo>
      ))}
      <Demo name="TextArea · inputs.plumField" use="Long answers, with a count that warns near the limit." stage={S.caption}>
        <TextArea value={note} onChange={setNote} label="Explain your method" max={80} look={inputs.plumField} />
      </Demo>
      <Demo name="Keypad · inputs.calcBody" use="Numeric answers on thick keys." stage={S.calculator}>
        <Keypad value={answer} onChange={setAnswer} label="Your answer" unit="mol" surface={inputs.calcBody} />
      </Demo>
    </Family>
  );
}
