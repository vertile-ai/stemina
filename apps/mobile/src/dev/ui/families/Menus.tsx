import { useState } from 'react';
import { View } from 'react-native';
import { menus } from '@app/ui/motion';
import { RadialMenu, Select } from '@app/ui/native/motion';
import { Txt, useTheme } from '@app/ui/native';
import { Demo, Family } from '../Demo';

const ADD = [
  { key: 'note', label: 'Note', icon: 'edit_note' },
  { key: 'photo', label: 'Photo', icon: 'image' },
  { key: 'video', label: 'Video', icon: 'movie' },
  { key: 'quiz', label: 'Quiz', icon: 'quiz' },
];
const RADIAL = [
  ['ring', 'Options burst out in a ring.'],
  ['drop', 'An ink drop spreads into a menu.'],
  ['pull', 'A track pulls out sideways.'],
  ['pick', 'Drag along the rows; let go to pick.'],
] as const;
type Tone = 'bannerChemistry' | 'bannerPhysics' | 'bannerMaths' | 'bannerBiology';
function Swatch({ tone }: { tone: Tone }) {
  const { c } = useTheme();
  return <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: c.lineStrong, backgroundColor: c[tone] }} />;
}
const SUBJECTS = [
  { key: 'chemistry', label: 'Chemistry', icon: <Swatch tone="bannerChemistry" /> },
  { key: 'physics', label: 'Physics', icon: <Swatch tone="bannerPhysics" /> },
  { key: 'maths', label: 'Mathematics', icon: <Swatch tone="bannerMaths" /> },
  { key: 'biology', label: 'Biology', icon: <Swatch tone="bannerBiology" /> },
];
const SELECTS = [
  ['slide', 'One plate slides between rows. The default.'],
  ['unfold', 'Rows drop in one by one.'],
  ['wipe', 'The chosen row fills and ticks.'],
  ['sink', 'Rows are keys; the one pressed sinks.'],
] as const;

export default function Menus() {
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [subject, setSubject] = useState<Record<string, string>>({});
  return (
    <Family name="Menus">
      {RADIAL.map(([name, use]) => (
        <Demo key={name} name={`menus.${name}`} use={use} stage={menus[name].stage}>
          <View style={{ alignItems: 'center', gap: 20 }}>
            <RadialMenu items={ADD} label="Add" look={menus[name]} onPick={(k) => setPicked((s) => ({ ...s, [name]: k }))} />
            <Txt size={14} color="ink2" accessibilityLiveRegion="polite">{picked[name] ? `Added: ${picked[name]}` : 'Nothing added yet'}</Txt>
          </View>
        </Demo>
      ))}
      {SELECTS.map(([name, use]) => (
        <Demo key={name} name={`menus.${name}`} use={use} stage={menus[name].stage} screen="top">
          <Select options={SUBJECTS} value={subject[name] ?? 'chemistry'} onChange={(k) => setSubject((s) => ({ ...s, [name]: k }))} label="Course" look={menus[name]} />
        </Demo>
      ))}
    </Family>
  );
}
