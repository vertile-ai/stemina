import { useEffect, useState } from 'react';
import { charts, numbers, players, timers, type Scene } from '../src/motion';
import { Button, IconButton } from '../src/web';
import { BarChart, Clock, FlipNumber, FocusDial, LineChart, Odometer, Player, Stepper, Timer } from '../src/web/motion';
import { sample, type Collection } from './example';

function Watch({ name, look, world = false }: { name: string; look: timers.ClockLook; world?: boolean }) {
  const [now, tick] = useState(() => Date.now());
  const [offset, set] = useState(0);
  const [beat, restart] = useState(0);
  // The second ticks restart with a jump, so the next one comes a whole second after it and never cuts it short.
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [beat]);
  const [city, pick] = useState('');
  /** Shows `ms` (a moment in local time) from now on. */
  const jumpTo = (ms: number) => { const t = Date.now(); tick(t); set(ms - t); restart(beat + 1); };
  const time = new Date(now + offset);
  const cities = [['UTC', 0], ['Perth', 8], ['Tokyo', 9]] as const;
  return <div className="pg-stack pg-clock">
    <Clock time={time} label={city ? `${name}, ${city}` : name} look={look} />
    {world ? <div className="pg-center">{cities.map(([c, hours]) => <Button key={c} size="sm" variant="quiet" aria-pressed={city === c}
      onClick={() => { pick(c); jumpTo(Date.now() + (hours * 60 + new Date().getTimezoneOffset()) * 60000); }}>{c}</Button>)}</div>
      : <div className="pg-center"><Button size="sm" variant="quiet" onClick={() => {
        const next = new Date(time);
        next.setHours(next.getHours() + 1, 0, 0, 0);
        jumpTo(next.getTime());
      }}>Next hour</Button>
      <IconButton tone="action" label="Local time" icon="replay" onClick={() => jumpTo(Date.now())} /></div>}
  </div>;
}
const watch = (id: string, name: string, look: timers.ClockLook) => sample(id, name, <Watch name={name} look={look} />, '', look.stage);

function Countdown({ name, look, total = 15 }: { name: string; look: Scene; total?: number }) {
  const [seconds, set] = useState(total);
  const [running, run] = useState(false);
  useEffect(() => {
    if (!running || !seconds) return;
    const id = setTimeout(() => set(seconds - 1), 1000);
    return () => clearTimeout(id);
  }, [running, seconds]);
  return <div className="pg-stack pg-clock">
    <Timer seconds={seconds} total={total} running={running} look={look} label={name} />
    <div className="pg-center">
      <Button size="sm" variant="quiet" onClick={() => { if (!seconds) set(total); run(!seconds || !running); }}>{!seconds ? 'Restart' : running ? 'Pause' : 'Start'}</Button>
      <IconButton label="Reset" icon="replay" tone="action" onClick={() => { run(false); set(total); }} />
    </div>
  </div>;
}
const timer = (id: string, name: string, look: Scene, total?: number) => sample(id, name, <Countdown {...{ name, look, total }} />, '', look.stage);

function Dial() {
  const [minutes, set] = useState(25);
  return <div className="pg-stack pg-clock">
    <FocusDial minutes={minutes} label="Focus minutes" onChange={set} />
    <div className="pg-center">{[15, 25, 45].map((m) => <Button key={m} size="sm" variant="quiet" aria-pressed={minutes === m} onClick={() => set(m)}>{m} min</Button>)}</div>
  </div>;
}

function Floating() {
  const [small, collapse] = useState(false);
  return <div className="pg-scroll-focus" tabIndex={0} aria-label="Task list" onScroll={e => collapse(e.currentTarget.scrollTop > 40)}>
    <div className="pg-floating" data-small={small}>
      {small ? <Timer look={timers.pill} seconds={44 * 60 + 58} total={3600} label="Focus left" />
        : <Timer look={timers.focus} seconds={45 * 60} total={3600} label="Focus left" />}
    </div>
    <p className="pg-muted">Scroll: the timer floats</p>
    {['Draft an outline', 'Edit the cover', 'Review colours', 'Export prints'].map((s, i) =>
      <p key={s} className="pg-task-row">{s}<b>{(i + 1) * 10} min</b></p>)}
  </div>;
}

function Track({ name, look }: { name: string; look: players.PlayerLook }) {
  const [playing, set] = useState(false);
  const [position, seek] = useState(28);
  useEffect(() => {
    if (!playing) return;
    if (position >= 120) { set(false); return; }
    const id = setTimeout(() => seek(position + 1), 1000);
    return () => clearTimeout(id);
  }, [playing, position]);
  return <Player title={name} subtitle="Silent preview" playing={playing} onPlayingChange={p => { if (p && position >= 120) seek(0); set(p); }}
    position={position} duration={120} onSeek={seek} look={look} />;
}
const player = (ids: string, name: string, look: players.PlayerLook) => sample(ids, name, <Track name={name} look={look} />, '', look.stage);

const DAYS = 'Mon Tue Wed Thu Fri Sat Sun'.split(' ');
function Series({ name, look }: { name: string; look: charts.ChartLook }) {
  const [period, change] = useState(false);
  const data = (period ? [2900, 4100, 3800, 5200, 4700, 6100, 5600] : [3400, 5200, 4600, 6800, 5600, 7400, 8640]).map((value, i) => ({ value, label: DAYS[i] }));
  return <div className="pg-stack">
    <LineChart label={name} data={data} look={look} />
    <div className="pg-center"><Button size="sm" variant="secondary" onClick={() => change(!period)}>{period ? 'Show this week' : 'Show last week'}</Button></div>
  </div>;
}
const SHOWS = [{ label: 'Noon', value: 2 }, { label: 'Dusk', value: 5 }, { label: 'Night', value: 8 }, { label: 'Late', value: 3 }];
const plot = (id: string, name: string, look: charts.ChartLook) => sample(id, name, <Series name={name} look={look} />, 'Drag to inspect', look.stage);

function Digits({ type }: { type: string }) {
  const [n, set] = useState(type === 'tile' ? 9 : type === 'wheel' ? 1284697 : 3);
  if (type === 'step') return <Stepper glow label="Quantity" min={0} max={100} value={n} onChange={set} />;
  return <div className="pg-center">
    <IconButton icon="remove" label="Subtract one" onClick={() => set(Math.max(0, n - 1))} />
    {type === 'tile' ? <FlipNumber value={n} look={numbers.tile} format={(v) => String(v).padStart(2, '0')} /> : <Odometer value={n} digits={7} className="text-28" />}
    <Button size="sm" onClick={() => set(n + 1)}>+1</Button>
  </div>;
}

export const media: Collection = {
  Clocks: [
    watch('31-clock-bounce', 'Ticking hand', timers.wall), watch('31-clock-flip', 'Flip clock', timers.flip),
    watch('31-clock-sunrise', 'Sunrise', timers.sunrise), watch('31-clock-orbit', 'Star trails', timers.orbit),
    watch('31-clock-nixie', 'Glow tubes', timers.tubes), watch('31-clock-matrix', 'Dot display', timers.dots),
    watch('31-clock-hourglass', 'Sand clock', timers.sandClock), watch('31-clock-watch', 'Gears', timers.gears),
    watch('31-clock-cuckoo', 'Cuckoo', timers.cuckoo), watch('31-clock-alarm', 'Alarm', timers.alarm),
    sample('32-glow-clock', 'World clock', <Watch name="World clock" look={timers.glowClock} world />, '', timers.glowClock.stage),
  ],
  Timers: [
    sample('04-rm23-01', 'Focus dial', <Dial />, 'Drag the dial', timers.focus.stage),
    sample('04-rm23-04', 'Floating focus', <Floating />, 'Scroll the list', timers.focus.stage),
    timer('16-geo-timer', 'Three seconds', timers.segments, 3), timer('32-glow-timer', 'Countdown', timers.ring, 10),
    timer('hourglass', 'Hourglass', timers.hourglass, 10), timer('fuse', 'Firework fuse', timers.fuse, 10), timer('burette', 'Titration', timers.burette, 10),
  ],
  Players: [
    player('16-geo-player 20-brut-player', 'Turntable', players.disc),
    player('17-ice-player', 'Frosted disc', players.frost),
    player('19-neumorph-player 18-mono-player', 'Wave console', players.bars),
    player('21-diffuse-player', 'Night glass', players.cover),
    player('32-glow-player', 'Light thread', players.thread),
    player('15-projector', 'Projector', players.projector),
  ],
  Charts: [
    plot('16-geo-curve 17-ice-chart 18-mono-chart 19-neumorph-chart', 'Listens this week', charts.curve), plot('16-geo-line', 'Visits this week', charts.lines),
    sample('20-brut-chart', 'Shows by time', <BarChart label="Shows by time" data={SHOWS} />, 'Tap a bar', charts.bars.stage),
  ],
  Numbers: [
    sample('16-geo-counter', 'Wheel tiles', <Digits type="tile" />, '', numbers.stages.desk), sample('20-brut-data 25-tool-numberflow', 'Odometer', <Digits type="wheel" />, '', numbers.stages.grid),
    sample('32-glow-stepper', 'Press and hold', <Digits type="step" />, '', numbers.stages.night),
  ],
};
