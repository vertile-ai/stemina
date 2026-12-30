import { useState } from 'react';
import { View } from 'react-native';
import { celebrations } from '@app/ui/motion';
import { Button, Txt } from '@app/ui/native';
import { Celebration, CelebrationButton } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

function LevelUp() {
  const [level, setLevel] = useState(14);
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <Celebration play={level} text={String(level)} n={level} style={{ alignSelf: 'stretch' }} />
      <Txt size={14} color="ink2" accessibilityLiveRegion="polite">Level {level}, {celebrations.MOLECULES[level % celebrations.MOLECULES.length].name}</Txt>
      <Button size="sm" variant="secondary" icon="arrow_upward" title="Level up" onPress={() => setLevel((n) => n + 1)} />
    </View>
  );
}

/** One celebration as the object to press, on its own stage. */
function Item({ look, name, use, text = 'Great' }: { look: celebrations.CelebrationLook; name: string; use: string; text?: string }) {
  return <Demo name={`celebrations.${name}`} use={use} stage={look.stage}><CelebrationButton look={look} label={`Play ${name}`} text={text} /></Demo>;
}

export default function Celebrations() {
  return (
    <Family name="Celebrations">
      <Demo name="celebrations.molecule" use="Levelling up. The molecule changes with the level." stage={celebrations.molecule.stage}><LevelUp /></Demo>
      <Item look={celebrations.confetti} name="confetti" use="Any win." />
      <Item look={celebrations.fireworks} name="fireworks" use="Big wins." />
      <Item look={celebrations.stamp} name="stamp" use="Checked, done, passed." text="Done" />
      <Item look={celebrations.paw} name="paw" use="A perfect set." text="10/10" />
      <Item look={celebrations.seeds} name="seeds" use="A fresh start." />
      <Item look={celebrations.bloom} name="bloom" use="A topic finished." />
      <Item look={celebrations.sparks} name="sparks" use="A first try, a new feature." />
      <Item look={celebrations.signature} name="signature" use="A title signed off." text="Well done" />
      <Item look={celebrations.ribbon} name="ribbon" use="Streaks and milestones." text="30" />
      <Item look={celebrations.birds} name="birds" use="Handed in, shared." />
      <Item look={celebrations.snow} name="snow" use="Winter, quiet wins." />
      <Item look={celebrations.crystal} name="crystal" use="A skill mastered." />
      <Item look={celebrations.constellation} name="constellation" use="A goal reached." />
      <Item look={celebrations.vortex} name="vortex" use="A big session done." />
      <Item look={celebrations.signal} name="signal" use="A connection made." />
      <Item look={celebrations.pulse} name="pulse" use="A check-in." />
    </Family>
  );
}
