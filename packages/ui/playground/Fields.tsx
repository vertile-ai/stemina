import { useState } from 'react';
import { inputs } from '../src/motion';
import { AddField, Checklist, CodeInput, DateStrip, Keypad, MonthCalendar, RadioChoices, RollingNumber, SearchField, Stage, TextArea, TypingScene, WheelPicker } from '../src/web/motion';
import { sample, type Collection } from './example';

const list = (labels: string[]) => labels.map(label => ({ id: label, label }));
const photos = list(['Blue hour', 'Night garden', 'First light', 'The moon', 'Moonrise', 'Night train']);
const S = inputs.stages;

function Code() {
  const [s, set] = useState('');
  return <CodeInput value={s} onChange={set} label="Verification code" length={5} />;
}
function Caption() {
  const [s, set] = useState('Contour lines spread outward, like ');
  return <TextArea value={s} onChange={set} label="Caption" max={48} placeholder="Write a short caption" look={inputs.plumField} />;
}
function Search({ look }: { look: inputs.FieldLook }) {
  const [s, set] = useState('');
  return <SearchField value={s} onChange={set} items={photos} placeholder="Search photos" label="Search photos" onPick={item => set(item.label)} look={look} />;
}
function Calculator() {
  const [amount, set] = useState('');
  const total = (parseFloat(amount) || 0) * 3;
  return <div className="pg-stack">
    <Keypad value={amount} onChange={set} label="Price per print" surface={inputs.calcBody} />
    <p>Three prints: <RollingNumber value={total} format={n => '$' + n.toFixed(2)} /></p>
  </div>;
}
function Tasks() {
  const [tasks, update] = useState(list(['Choose a cover', 'Edit captions', 'Export photos']));
  const [done, set] = useState([tasks[0].id]);
  return <div className="pg-stack">
    <AddField label="Add task" placeholder="Add a task" look={inputs.glowField} onAdd={label => update([...tasks, { id: String(tasks.length), label }])} />
    <Checklist title="Today" items={tasks.slice(-3)} done={done} look={inputs.glowTick} surface={inputs.glowCard}
      onToggle={id => set(done.includes(id) ? done.filter(i => i !== id) : [...done, id])} />
  </div>;
}
function Preferences() {
  const [value, set] = useState('Normal');
  const [done, tick] = useState(['Autosave']);
  return <Stage look={inputs.clayCard} className="pg-prefs">
    <Checklist title="Show" items={list(['Autosave', 'Alerts', 'Sync'])} done={done} look={inputs.clayBox} settings
      onToggle={id => tick(done.includes(id) ? done.filter(i => i !== id) : [...done, id])} />
    <RadioChoices label="Sound" options={list(['Quiet', 'Normal', 'Loud'])} value={value} onChange={set} look={inputs.clayDot} />
  </Stage>;
}
function Typing({ look }: { look: inputs.KeyboardLook }) {
  const [s, set] = useState('');
  return <TypingScene value={s} onChange={set} label="Type a word" look={look} />;
}

function Week() {
  const [date, set] = useState(new Date());
  return <DateStrip label="Choose a day" value={date} onChange={set} />;
}
function Month() {
  const [date, set] = useState(new Date());
  return <MonthCalendar value={date} onChange={set} surface={inputs.roseCard} />;
}
function Picker({ label, options, surface, big }: { label: string; options: string[]; surface: inputs.FieldLook['well']; big?: boolean }) {
  const [value, set] = useState(2);
  return <WheelPicker label={label} options={options} value={value} onChange={set} surface={surface} big={big} className="pg-wheel" />;
}
function City() {
  const [city, set] = useState('London');
  return (
    <Stage look={inputs.roseCard} className="pg-city">
      <RadioChoices label="City" options={list(['Adelaide', 'Berlin', 'London', 'New York', 'Tokyo', 'Warsaw'])} value={city} onChange={set} band={inputs.roseBand} look={inputs.roseDot} />
    </Stage>
  );
}
function DateWheels() {
  const [year, setYear] = useState(2);
  const [month, setMonth] = useState(5);
  const [day, setDay] = useState(16);
  const count = new Date(2024 + year, month + 1, 0).getDate();
  return <div className="pg-wheels">
    <WheelPicker label="Day" options={Array.from({ length: count }, (_, i) => String(i + 1))} value={Math.min(day, count - 1)} onChange={setDay} surface={inputs.tile} />
    <WheelPicker label="Month" options={'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')} value={month} onChange={setMonth} surface={inputs.tile} />
    <WheelPicker label="Year" options={['2024', '2025', '2026', '2027', '2028']} value={year} onChange={setYear} surface={inputs.tile} />
  </div>;
}

export const fields: Collection = {
  Inputs: [
    sample('21-diffuse-code', 'Verification code', <Code />, 'Type the digits', S.code),
    sample('16-geo-textarea', 'Caption', <Caption />, 'Write past the limit', S.caption),
    sample('10-keycap-calculator', 'Print calculator', <Calculator />, 'Enter a price per print', S.calculator),
    sample('15-search-keys 17-ice-search 18-mono-search 18-mono-results 19-neumorph-search 19-neumorph-results', 'Photo search', <Search look={inputs.iceField} />, '', S.ice),
    sample('20-brut-search', 'Quick find', <Search look={inputs.brutField} />, '', S.brut),
    sample('32-glow-input 32-glow-checklist 17-ice-checkbox 20-brut-list', 'Task composer', <Tasks />, 'Add a task, tick it off', S.tasks),
    sample('19-neumorph-choices 18-mono-choices 16-geo-list 17-ice-radio 20-brut-radio', 'Preferences', <Preferences />, '', S.settings),
  ],
  Keyboards: [
    sample('22-keyboard-typewriter', 'Typewriter', <Typing look={inputs.typewriter} />, 'Tap the paper and type', inputs.typewriter.stage),
    sample('15-typewriter', 'Typewriter buddy', <Typing look={inputs.buddy} />, 'Tap it and type, then Enter', inputs.buddy.stage),
    sample('22-keyboard-cat', 'Typing cat', <Typing look={inputs.companion} />, 'Type, then press Enter', inputs.companion.stage),
    sample('22-keyboard-garden', 'Letter garden', <Typing look={inputs.garden} />, 'Every letter grows a flower', inputs.garden.stage),
    sample('22-keyboard-melody', 'Melody keys', <Typing look={inputs.melody} />, 'Enter plays it back', inputs.melody.stage),
    sample('22-keyboard-laser', 'Laser display', <Typing look={inputs.laser} />, 'Type in capitals or not', inputs.laser.stage),
  ],
  Pickers: [
    sample('05-rm24-01 18-mono-calendar', 'Week strip', <Week />, 'Drag to select', S.week),
    sample('05-rm24-03', 'Repetitions', <Picker label="Repetitions" options={Array.from({ length: 20 }, (_, i) => String(i + 1))} surface={inputs.drum} big />, 'Drag or scroll', S.reps),
    sample('32-glow-picker', 'City', <City />, '', S.city),
    sample('32-glow-calendar 17-ice-date', 'Month', <Month />, '', S.month),
    sample('19-neumorph-calendar', 'Date wheels', <DateWheels />, '', S.wheels),
  ],
};
