import { useState } from 'react';
import { Image } from 'react-native';
import { navs } from '@app/ui/motion';
import { Txt } from '@app/ui/native';
import { NavBar, Pager, Tabs, type NavItem } from '@app/ui/native/motion';
import { Demo, Family } from '../Demo';

const PLACES: NavItem[] = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'learn', label: 'Learn', icon: 'school' },
  { key: 'arena', label: 'Arena', icon: 'swords' },
  { key: 'friends', label: 'Friends', icon: 'group', badge: 3 },
  { key: 'me', label: 'Me', icon: <Image source={require('../../../../../web/public/assets/comp-platypus-portrait.webp')} style={{ width: '120%', height: '120%', borderRadius: 99 }} /> },
];
const LOOKS = [
  ['bulge', 'The phone app’s bar. The default.'],
  ['label', 'The name opens beside the icon.'],
  ['island', 'A few main places.'],
  ['spring', 'Drag the bead along.'],
  ['lens', 'Drag the lens, or tap.'],
  ['flip', 'Tiles flip over.'],
  ['orbit', 'More places than fit.'],
  ['bookmark', 'Sections of one place.'],
  ['spotlight', 'Drag the beam along.'],
  ['split', 'Drag the big button.'],
  ['ink', 'The ink stretches and catches up.'],
  ['glowDock', 'A glowing frame stretches between places.'],
] as const;

export default function Navigation() {
  const [at, setAt] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<Record<string, string>>({ underline: 'notes', pill: '4:3', keys: 'focus', slide: 'sat' });
  const [page, setPage] = useState(1);
  const tabs = (name: string) => ({ value: tab[name], onChange: (k: string) => setTab((s) => ({ ...s, [name]: k })) });
  return (
    <Family name="Navigation">
      {LOOKS.map(([name, use]) => (
        <Demo key={name} name={`navs.${name}`} use={use} stage={navs[name].stage} screen={navs[name].stage ? 'bottom' : undefined}>
          {navs[name].stage ? <Txt weight="bold">{PLACES.find((x) => x.key === (at[name] ?? 'learn'))?.label}</Txt> : null}
          <NavBar items={PLACES} value={at[name] ?? 'learn'} onChange={(k) => setAt((s) => ({ ...s, [name]: k }))} look={navs[name]} label="Main" />
        </Demo>
      ))}
      <Demo name="navs.underline" stage={navs.underline.stage} screen="top" use="Sections of a page. The default tabs.">
        <Tabs {...tabs('underline')} label="Topic" items={[{ key: 'notes', label: 'Notes' }, { key: 'practice', label: 'Practice' }, { key: 'exam', label: 'Exam' }]} />
      </Demo>
      <Demo name="navs.pill" stage={navs.pill.stage} screen="top" use="A segmented choice.">
        <Tabs {...tabs('pill')} look={navs.pill} label="Ratio" items={[{ key: '1:1', label: '1:1' }, { key: '4:3', label: '4:3' }, { key: '16:9', label: '16:9' }]} />
      </Demo>
      <Demo name="navs.keys" stage={navs.keys.stage} screen="top" use="Modes, as keys.">
        <Tabs {...tabs('keys')} look={navs.keys} label="Mode" items={[{ key: 'calm', label: 'Calm' }, { key: 'focus', label: 'Focus' }, { key: 'sleep', label: 'Sleep' }]} />
      </Demo>
      <Demo name="navs.slide" stage={navs.slide.stage} screen="top" use="Two or three bold choices.">
        <Tabs {...tabs('slide')} look={navs.slide} label="Day" items={[{ key: 'sat', label: 'Saturday' }, { key: 'sun', label: 'Sunday' }]} />
      </Demo>
      <Demo name="navs.dots" stage={navs.dots.stage} screen="bottom" use="Pages of a walkthrough.">
        <Txt weight="bold">Page {page + 1} of 4</Txt>
        <Pager count={4} value={page} onChange={setPage} label="Walkthrough" />
      </Demo>
    </Family>
  );
}
