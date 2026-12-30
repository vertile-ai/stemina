import { useState } from 'react';
import { View } from 'react-native';
import { numbers } from '@app/ui/motion';
import { Button, Icon, Txt } from '@app/ui/native';
import { FlipNumber, RollingNumber, Stepper } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

const row = { flexDirection: 'row', gap: 8, marginTop: 4 } as const;

export default function Numbers() {
  const [score, setScore] = useState(1240);
  const [xp, setXp] = useState(980);
  const [streak, setStreak] = useState(9);
  const [flip, setFlip] = useState(9);
  const [tile, setTile] = useState(9);
  const [minutes, setMinutes] = useState(25);
  return (
    <Family name="Numbers">
      <Demo name="RollingNumber" use="Arena scores. Digits roll up as points come in.">
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Txt color="ink2">alex_k</Txt><RollingNumber value={score} size={40} display /><Txt color="ink2">pts</Txt>
        </View>
        <View style={row}>
          <Button size="sm" title="Right answer" onPress={() => setScore((s) => s + 60 + Math.floor(Math.random() * 90))} />
          <Button size="sm" variant="secondary" title="Penalty" onPress={() => setScore((s) => Math.max(0, s - 75))} />
        </View>
      </Demo>
      <Demo name="RollingNumber" use="XP: places open past 999 and fold when it shrinks.">
        <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
          <Txt color="ink2">You have </Txt><RollingNumber value={xp} color="brandInk" /><Txt color="ink2"> XP this week.</Txt>
        </View>
        <View style={row}>
          <Button size="sm" title="+15 XP" onPress={() => setXp((s) => s + 15)} />
          <Button size="sm" variant="secondary" title="Cross 1,000" onPress={() => setXp((s) => (s >= 1000 ? 985 : 1005))} />
        </View>
      </Demo>
      <Demo name="RollingNumber" use="Day streak, beside an icon.">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="local_fire_department" size={28} color="streak" /><RollingNumber value={streak} size={28} /><Txt color="ink2" weight="bold">day streak</Txt>
        </View>
        <View style={row}>
          <Button size="sm" title="Next day" onPress={() => setStreak((s) => s + 1)} />
          <Button size="sm" variant="secondary" title="Reset" onPress={() => setStreak(0)} />
        </View>
      </Demo>
      <Demo name="FlipNumber · numbers.flap" use="A split-flap board, for scores and timers.">
        <FlipNumber value={flip} />
        <View style={row}>
          <Button size="sm" title="+1" onPress={() => setFlip((s) => s + 1)} />
          <Button size="sm" variant="secondary" title="−1" onPress={() => setFlip((s) => Math.max(0, s - 1))} />
        </View>
      </Demo>
      <Demo name="FlipNumber · numbers.tile" use="Wheels the digit rolls through: up as it grows." stage={numbers.stages.desk}>
        <FlipNumber value={tile} look={numbers.tile} format={(n) => String(n).padStart(2, '0')} />
        <View style={row}>
          <Button size="sm" title="+1" onPress={() => setTile((s) => Math.min(99, s + 1))} />
          <Button size="sm" variant="secondary" title="−1" onPress={() => setTile((s) => Math.max(0, s - 1))} />
        </View>
      </Demo>
      <Demo name="Stepper" use="Minutes of practice. Hold a button to keep counting." stage={numbers.stages.night}>
        <Stepper style={{ alignSelf: 'stretch' }} value={minutes} onChange={setMinutes} label="Minutes" min={5} max={120} step={5} format={(n) => `${n} min`} />
      </Demo>
    </Family>
  );
}
