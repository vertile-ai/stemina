import { useState } from 'react';
import { View } from 'react-native';
import { charts } from '@app/ui/motion';
import { Button } from '@app/ui/native';
import { BarChart, LineChart } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const week = (v: number[]) => v.map((value, i) => ({ label: DAYS[i], value }));
const XP = week([320, 540, 410, 760, 690, 980, 860]);
const MINUTES = { this: week([25, 40, 15, 55, 35, 60, 45]), last: week([30, 20, 35, 25, 50, 30, 20]) };
const ANSWERS = [{ label: 'Morning', value: 12 }, { label: 'Lunch', value: 5 }, { label: 'Evening', value: 18 }, { label: 'Night', value: 9 }];

export default function Charts() {
  const [which, setWhich] = useState<'this' | 'last'>('this');
  return (
    <Family name="Charts">
      <Demo name="LineChart · charts.curve" use="XP this week. Drag along the line." stage={charts.curve.stage}>
        <LineChart data={XP} label="XP this week" style={{ alignSelf: 'stretch' }} />
      </Demo>
      <Demo name="LineChart · charts.lines" use="Minutes a day. Switch weeks: the points move to their new places." stage={charts.lines.stage}>
        <LineChart data={MINUTES[which]} look={charts.lines} label="Minutes practised" format={(n) => `${Math.round(n)} min`} style={{ alignSelf: 'stretch' }} />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
          {(['this', 'last'] as const).map((w) => (
            <Button key={w} size="sm" variant={w === which ? 'primary' : 'secondary'} title={w === 'this' ? 'This week' : 'Last week'} onPress={() => setWhich(w)} />
          ))}
        </View>
      </Demo>
      <Demo name="BarChart · charts.bars" use="Answers by time of day. Tap a bar." stage={charts.bars.stage}>
        <BarChart data={ANSWERS} label="Answers by time of day" style={{ alignSelf: 'stretch' }} />
      </Demo>
    </Family>
  );
}
