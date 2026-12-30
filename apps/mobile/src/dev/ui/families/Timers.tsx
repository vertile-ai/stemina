import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { timers, type Scene } from '@app/ui/motion';
import { IconButton } from '@app/ui/native';
import { Clock, Timer } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

/** Counts down from `total` once a second; the button starts it again. */
function Countdown({ total, look, label }: { total: number; look: Scene; label: string }) {
  const [left, setLeft] = useState(total);
  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);
  return (
    <View style={{ gap: 8, alignSelf: 'stretch' }}>
      <Timer seconds={left} total={total} label={label} look={look} />
      <View style={{ alignSelf: 'flex-end' }}><IconButton icon="replay" label="Start again" onPress={() => setLeft(total)} /></View>
    </View>
  );
}

/** A ticking clock that starts at `from` ("11:59:52", just before the hour) and runs `speed` times faster than real time. */
function Ticking({ look, from, speed = 1 }: { look: timers.ClockLook; from: string; speed?: number }) {
  const [time, setTime] = useState(() => { const [h, m, s] = from.split(':').map(Number); return new Date(2026, 11, 26, h, m, s); });
  useEffect(() => {
    const id = setInterval(() => setTime((d) => new Date(d.getTime() + 1000 * speed)), 1000);
    return () => clearInterval(id);
  }, [speed]);
  return <Clock time={time} look={look} />;
}

export default function Timers() {
  return (
    <Family name="Timers">
      <Demo name="timers.fuse" use="Arena rounds. The default." stage={timers.fuse.stage}><Countdown total={20} look={timers.fuse} label="Round" /></Demo>
      <Demo name="timers.ring" use="A plain countdown." stage={timers.ring.stage}><Countdown total={30} look={timers.ring} label="Question" /></Demo>
      <Demo name="timers.focus" use="Study sessions." stage={timers.focus.stage}><Countdown total={25 * 60} look={timers.focus} label="Focus" /></Demo>
      <Demo name="timers.segments" use="A quick drill." stage={timers.segments.stage}><Countdown total={36} look={timers.segments} label="Drill" /></Demo>
      <Demo name="timers.hourglass" use="Short calm waits." stage={timers.hourglass.stage}><Countdown total={15} look={timers.hourglass} label="Think" /></Demo>
      <Demo name="timers.burette" use="A practical." stage={timers.burette.stage}><Countdown total={45} look={timers.burette} label="Practical" /></Demo>
      <Demo name="timers.pill" use="Floats over a page." stage={timers.pill.stage}><Countdown total={45 * 60} look={timers.pill} label="Focus" /></Demo>
      <Demo name="timers.wall" use="Clock: a springy second hand." stage={timers.wall.stage}><Ticking look={timers.wall} from="11:59:52" /></Demo>
      <Demo name="timers.alarm" use="Clock: bells on the hour." stage={timers.alarm.stage}><Ticking look={timers.alarm} from="11:59:52" /></Demo>
      <Demo name="timers.cuckoo" use="Clock: the companion calls the hour." stage={timers.cuckoo.stage}><Ticking look={timers.cuckoo} from="11:59:55" /></Demo>
      <Demo name="timers.flip" use="Clock: flip cards." stage={timers.flip.stage}><Ticking look={timers.flip} from="11:58:00" speed={20} /></Demo>
      <Demo name="timers.dots" use="Clock: a dot display." stage={timers.dots.stage}><Ticking look={timers.dots} from="11:58:00" speed={20} /></Demo>
      <Demo name="timers.tubes" use="Clock: digits in test tubes." stage={timers.tubes.stage}><Ticking look={timers.tubes} from="11:58:00" speed={20} /></Demo>
      <Demo name="timers.orbit" use="Clock: a planet for the seconds." stage={timers.orbit.stage}><Ticking look={timers.orbit} from="07:15:00" /></Demo>
      <Demo name="timers.sunrise" use="Clock: sun and moon, for world time." stage={timers.sunrise.stage}><Ticking look={timers.sunrise} from="05:30:00" speed={600} /></Demo>
      <Demo name="timers.gears" use="Clock: turning gears." stage={timers.gears.stage}><Ticking look={timers.gears} from="10:08:30" /></Demo>
      <Demo name="timers.glowClock" use="Clock: world time on glass." stage={timers.glowClock.stage}><Ticking look={timers.glowClock} from="05:30:00" speed={600} /></Demo>
      <Demo name="timers.sandClock" use="Clock: turns over each minute." stage={timers.sandClock.stage}><Ticking look={timers.sandClock} from="09:59:50" /></Demo>
    </Family>
  );
}
