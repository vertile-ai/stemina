import { useState } from 'react';
import { View } from 'react-native';
import { pulls } from '@app/ui/motion';
import { Icon, IconButton, Txt, useTheme } from '@app/ui/native';
import { PullToRefresh } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

const ROWS = ['Equilibrium', 'Moles', 'Acids and bases', 'Kinematics', 'Waves'];
const FRESH = ['Redox', 'Momentum', 'Cells'];

/** A short list; every refresh (1.5 s) brings a new row in at the top, marked as new. Pull it down, or press the button. */
function List({ look }: { look: pulls.PullLook }) {
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  const [n, setN] = useState(0);
  const refresh = () => { setBusy(true); setTimeout(() => { setBusy(false); setN((x) => x + 1); }, 1500); };
  const fresh = Array.from({ length: n }, (_, i) => FRESH[i % FRESH.length]).reverse();
  return (
    <View style={{ gap: 8, alignSelf: 'stretch' }}>
      <PullToRefresh refreshing={busy} onRefresh={refresh} look={look} style={{ height: 280 }}>
        {[...fresh, ...ROWS].map((t, i) => (
          <View key={n - i} style={{ height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 8, paddingHorizontal: 10, borderRadius: 12,
            backgroundColor: i === 0 && n ? c.selected : undefined, borderBottomWidth: 1, borderColor: c.line }}>
            <Txt size={15} weight="bold">{t}</Txt>
            {i === 0 && n ? <Icon name="check_circle" size={20} color="success" label="New" /> : <Txt size={13} color="muted">{String(40 + ((t.length * 7) % 30))}</Txt>}
          </View>
        ))}
      </PullToRefresh>
      <View style={{ alignSelf: 'flex-end' }}><IconButton icon="refresh" label="Play the refresh" onPress={() => !busy && refresh()} /></View>
    </View>
  );
}

const LOOKS: [Exclude<keyof typeof pulls, 'rubber' | 'MIN_SHOW' | 'TRIGGER'>, string][] = [
  ['leap', 'A pixel frog tongues a coin. The default.'],
  ['jelly', 'A jelly drop snaps into a tick.'],
  ['duck', 'A rubber duck surfs off a wave.'],
  ['fishing', 'A cat lands a fish.'],
  ['lamp', 'Pull the chain, the room lights up.'],
  ['capsule', 'A gumball machine drops a star.'],
  ['coffee', 'An espresso pours with a heart.'],
  ['rocket', 'A slingshot fires a rocket.'],
  ['rainbow', 'A cloud splits around a rainbow.'],
  ['vinyl', 'The tonearm drops, the record plays.'],
  ['paper', 'A paper card gets stamped.'],
  ['buoy', 'Buoyancy pops a float out of the water.'],
  ['magnet', 'A magnet picks up paper clips.'],
  ['titrate', 'A titration turns pink.'],
  ['prism', 'A prism fans out the spectrum.'],
  ['stirrer', 'A stirrer swirls dye through water.'],
  ['sine', 'A unit circle rolls out a sine wave.'],
  ['mitosis', 'A cell divides in two.'],
];

export default function PullToRefreshFamily() {
  return (
    <Family name="Pull to refresh">
      {LOOKS.map(([k, use]) => <Demo key={k} name={`pulls.${k}`} use={use} stage={pulls[k].stage}><List look={pulls[k]} /></Demo>)}
    </Family>
  );
}
