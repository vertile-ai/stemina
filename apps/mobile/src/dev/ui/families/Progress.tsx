import { useState } from 'react';
import { View } from 'react-native';
import { progress } from '@app/ui/motion';
import { IconButton } from '@app/ui/native';
import { ProgressArt } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

/** One look on its own stage with its own value: finish or start again, one step back, one step on. */
function Try({ look, name, use, total = 100, label = 'Progress' }: { look: progress.ProgressLook; name: string; use: string; total?: number; label?: string }) {
  const step = total === 100 ? 10 : 1;
  const [v, setV] = useState(Math.round(total * 0.6));
  return (
    <Demo name={`progress.${name}`} use={use} stage={look.stage}>
      <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: 10 }}>
        <ProgressArt value={v} total={total} label={label} look={look} style={{ alignSelf: 'stretch', alignItems: 'center' }} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <IconButton icon={v >= total ? 'replay' : 'check'} label={v >= total ? 'Start again' : 'Finish'} onPress={() => setV(v >= total ? 0 : total)} />
          <IconButton icon="chevron_left" label="Step back" disabled={v <= 0} onPress={() => setV((n) => Math.max(0, n - step))} />
          <IconButton icon="chevron_right" label="Step on" disabled={v >= total} onPress={() => setV((n) => Math.min(total, n + step))} />
        </View>
      </View>
    </Demo>
  );
}

export default function Progress() {
  return (
    <Family name="Progress">
      <Try look={progress.flask} name="flask" use="A practice set: a drop per right answer." total={5} label="Practice set" />
      <Try look={progress.tube} name="tube" use="Filling up: a liquid tube." />
      <Try look={progress.bar} name="bar" use="Any progress. The default." />
      <Try look={progress.pill} name="pill" use="Saving or exporting." />
      <Try look={progress.inkOval} name="inkOval" use="Saving, brutalist card." />
      <Try look={progress.steps} name="steps" use="Milestones at each quarter." />
      <Try look={progress.stages} name="stages" use="Three named stages." />
      <Try look={progress.ring} name="ring" use="Syncing, in a small space." />
      <Try look={progress.segments} name="segments" use="Counted questions in a ring." total={8} />
      <Try look={progress.bricks} name="bricks" use="Building up a set, one per answer." total={10} />
      <Try look={progress.flaps} name="flaps" use="Numbered steps." />
      <Try look={progress.fuse} name="fuse" use="Something about to go off." />
      <Try look={progress.zipper} name="zipper" use="Packing up or closing." />
      <Try look={progress.brush} name="brush" use="Writing or drafting." />
      <Try look={progress.laser} name="laser" use="Making or engraving." />
      <Try look={progress.lava} name="lava" use="Pressure building." />
      <Try look={progress.jelly} name="jelly" use="Playful filling." />
      <Try look={progress.levels} name="levels" use="Audio levels." />
      <Try look={progress.wave} name="wave" use="Listening tasks." />
    </Family>
  );
}
