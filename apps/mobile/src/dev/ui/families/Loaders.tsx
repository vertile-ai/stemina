import { useState } from 'react';
import { View } from 'react-native';
import { loaders } from '@app/ui/motion';
import { IconButton } from '@app/ui/native';
import { Loader } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

/** One loader that can be finished and started again. */
function Try({ look, name, use }: { look: loaders.LoaderLook; name: string; use: string }) {
  const [done, setDone] = useState(false);
  return (
    <Demo name={`loaders.${name}`} use={use} stage={look.stage}>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Loader look={look} done={done} label={done ? 'Loaded' : 'Loading'} />
        <IconButton icon={done ? 'replay' : 'check'} label={done ? 'Load again' : 'Finish loading'} onPress={() => setDone((d) => !d)} />
      </View>
    </Demo>
  );
}

export default function Loaders() {
  return (
    <Family name="Loaders">
      <Try look={loaders.dots} name="dots" use="Any wait. The default." />
      <Try look={loaders.ruler} name="ruler" use="A wait in Maths." />
      <Try look={loaders.springs} name="springs" use="A wait in Physics." />
      <Try look={loaders.tubes} name="tubes" use="A wait in Chemistry." />
      <Try look={loaders.pod} name="pod" use="A wait in Biology." />
      <Try look={loaders.ring} name="ring" use="A wait with a number." />
      <Try look={loaders.ice} name="ice" use="A calm wait in a narrow space." />
      <Try look={loaders.drops} name="drops" use="A longer wait that fills." />
      <Try look={loaders.cell} name="cell" use="A friendly wait in Biology." />
      <Try look={loaders.blocks} name="blocks" use="Building a set." />
      <Try look={loaders.radar} name="radar" use="Searching or matching." />
      <Try look={loaders.petals} name="petals" use="Preparing something new." />
      <Try look={loaders.rocket} name="rocket" use="Starting a game or lesson." />
      <Try look={loaders.tape} name="tape" use="Loading audio or video." />
      <Try look={loaders.flip} name="flip" use="Counting the seconds of a wait." />
      <Try look={loaders.pulse} name="pulse" use="Small spaces." />
      <Try look={loaders.spokes} name="spokes" use="The classic wait." />
    </Family>
  );
}
