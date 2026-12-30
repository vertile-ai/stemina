import { useState } from 'react';
import { quantities, switches } from '@app/ui/motion';
import { Quantity, Switch, SwitchArt } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

const heroes: [string, string, switches.SwitchLook, string][] = [
  ['switches.sky', 'Dark mode: on is night.', switches.sky, 'Dark mode'],
  ['switches.metal', 'Sound and other real-world settings.', switches.metal, 'Music'],
  ['switches.jelly', 'Playful settings.', switches.jelly, 'Sound effects'],
  ['switches.glass', 'A calm setting on a dark screen.', switches.glass, 'Focus mode'],
  ['switches.lamp', 'Hints: pull the cord.', switches.lamp, 'Show hints'],
  ['switches.classic', 'Plain and familiar.', switches.classic, 'Daily reminder'],
  ['switches.block', 'Agree or mark done.', switches.block, 'I have revised this topic'],
  ['switches.pixel', 'Sync and downloads.', switches.pixel, 'Download for offline'],
  ['switches.flap', 'Reminders and alerts.', switches.flap, 'Exam alerts'],
  ['switches.circuit', 'Game screens.', switches.circuit, 'Hard mode'],
  ['switches.ice', 'Calm settings.', switches.ice, 'Auto save'],
  ['switches.power', 'Start a focus session.', switches.power, 'Focus timer'],
];
const counts: [string, string, quantities.QuantityLook, number][] = [
  ['quantities.roll', 'Any count. The default.', quantities.roll, 1],
  ['quantities.drop', 'Playful counts.', quantities.drop, 4],
  ['quantities.flip', 'A board: try 09 to 10.', quantities.flip, 9],
  ['quantities.drag', 'Pull the handle sideways.', quantities.drag, 10],
  ['quantities.hold', 'Long ranges: hold a key.', quantities.hold, 9],
  ['quantities.rocker', 'Press the top or the bottom.', quantities.rocker, 2],
  ['quantities.stack', 'Counting things.', quantities.stack, 3],
  ['quantities.matrix', 'Scores and timers.', quantities.matrix, 4],
  ['quantities.capsule', 'A basket: it folds away at zero.', quantities.capsule, 1],
  ['quantities.glassScale', 'A few neighbouring values.', quantities.glassScale, 2],
];

function Hero({ look, label }: { look: switches.SwitchLook; label: string }) {
  const [on, set] = useState(false);
  return <SwitchArt look={look} label={label} checked={on} onChange={set} />;
}
function Count({ look, start, label }: { look: quantities.QuantityLook; start: number; label: string }) {
  const [n, set] = useState(start);
  return <Quantity look={look} label={label} value={n} min={look.mode === 'scale' ? 1 : 0} onChange={set} />;
}

export default function Switches() {
  const [on, setOn] = useState(true);
  return (
    <>
      <Family name="Switches">
        <Demo name="switches.pill" use="A setting in a row. The default."><Switch checked={on} onChange={setOn} label="Daily reminder" /></Demo>
        {heroes.map(([name, use, look, label]) => (
          <Demo key={name} name={`SwitchArt · ${name}`} use={use} stage={look.stage}><Hero look={look} label={label} /></Demo>
        ))}
      </Family>
      <Family name="Counters">
        {counts.map(([name, use, look, start]) => (
          <Demo key={name} name={`Quantity · ${name}`} use={use} stage={look.stage}><Count look={look} start={start} label="Number of cards" /></Demo>
        ))}
      </Family>
    </>
  );
}
