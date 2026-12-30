import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { pointer } from '@app/ui/motion';
import { Button, useTheme } from '@app/ui/native';
import { CelebrationButton, KeyedText, PointerPad } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

/** The companion reads along: its eyes follow the caret while the field has focus. */
function CaretWatcher() {
  const { c } = useTheme();
  const [name, setName] = useState('');
  const [caret, setCaret] = useState<number | null>(null);
  return (
    <View style={{ gap: 10, alignSelf: 'stretch' }}>
      <PointerPad label="Robot reading along" at={caret === null ? undefined : [Math.min(1, 0.15 + (caret / 24) * 0.7), 0.9]} />
      <TextInput value={name} placeholder="Your name" accessibilityLabel="Your name" placeholderTextColor={c.muted} onChangeText={setName}
        onSelectionChange={(e) => setCaret(e.nativeEvent.selection.start)} onFocus={() => setCaret(name.length)} onBlur={() => setCaret(null)}
        style={{ height: 44, borderRadius: 12, borderWidth: 2, borderColor: c.line, backgroundColor: c.surface, paddingHorizontal: 12, fontSize: 16, color: c.ink }} />
    </View>
  );
}

export default function PointerAndText() {
  const [again, setAgain] = useState(0);
  return (
    <Family name="Pointer and text">
      <Demo name="pointer.buddy" use="A companion that watches your finger. Tap to change its mood." stage={pointer.buddy.stage}><PointerPad label="Robot, tap to change its mood" /></Demo>
      <Demo name="pointer.buddy + at" use="Eyes follow the text caret." stage={pointer.buddy.stage}><CaretWatcher /></Demo>
      <Demo name="pointer.squash" use="A heading that gives way to your finger." stage={pointer.squash.stage}><PointerPad look={pointer.squash} label="Shape" text="Shape" /></Demo>
      <Demo name="pointer.magnifier" use="Hold and drag to look closer." stage={pointer.magnifier.stage}><PointerPad look={pointer.magnifier} label="Plant cells under a microscope" /></Demo>
      <Demo name="pointer.swarm" use="Classmates gather around your finger." stage={pointer.swarm.stage}><PointerPad look={pointer.swarm} label="Classmates' cursors" /></Demo>
      <Demo name="pointer.snap" use="Even spacing. Tap to drop a copy." stage={pointer.snap.stage}><PointerPad look={pointer.snap} label="Lay cards out evenly, tap to drop a copy" /></Demo>
      <Demo name="pointer.iridescent" use="A pearly ring. Drag to tilt it and move the light." stage={pointer.iridescent.stage}><PointerPad look={pointer.iridescent} label="Pearly ring, drag to tilt" /></Demo>
      <Demo name="pointer.silk" use="Silk lit from behind. Drag to lift a fold." stage={pointer.silk.stage}><PointerPad look={pointer.silk} label="Silk, drag to lift a fold" /></Demo>
      <Demo name="pointer.together" use="Three cursors build a card together. Tap to watch it again." stage={pointer.together.stage}><CelebrationButton look={pointer.together} label="Play drawing together" text="Lab report" /></Demo>
      <Demo name="KeyedText" use="A title that rolls in by character.">
        <KeyedText text="Balance the equation" run={again} size={28} display />
        <Button size="sm" variant="secondary" title="Again" onPress={() => setAgain(again + 1)} style={{ alignSelf: 'flex-start' }} />
      </Demo>
    </Family>
  );
}
