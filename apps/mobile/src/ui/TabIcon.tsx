// The tab bar's own icons: chunky, rounded flat shapes in full colour, each with one darker shade under it for depth (as
// the buttons sit on their edge). Drawn on a 32 grid; they read on light and dark bars. Me is the learner's champion.
import { DEFAULT_COMPANION_ID } from '@app/shared';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useMe } from '../session';
import { useTheme } from '../theme';
import { DuelIcon } from './Art';
import { ChampionFace } from './Champion';

export type Tab = 'index' | 'learn' | 'arena' | 'me';

/** How far the bar's bulge under the selected tab rises over the bottom of the screen above it. */
export const TAB_BULGE = 18;

export function TabIcon({ tab, size = 32 }: { tab: Tab; size?: number }) {
  const { look } = useTheme();
  if (tab === 'me') return <MeFace size={size} />;
  if (tab === 'arena' && look === 'christmas') return <DuelIcon size={size} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      {tab === 'index' ? <House /> : tab === 'learn' ? <Cap /> : <Trophy />}
    </Svg>
  );
}

function MeFace({ size }: { size: number }) {
  const me = useMe();
  return <ChampionFace id={me.profile.equippedCompanionId ?? DEFAULT_COMPANION_ID} size={size} />;
}

const ROOF = 'M4.5 15.5 16 5.5l11.5 10';

function House() {
  return (
    <G>
      <Rect x="7" y="13" width="18" height="16" rx="3.5" fill="#e3961c" />
      <Rect x="7" y="13" width="18" height="13.5" rx="3.5" fill="#ffc83d" />
      <Rect x="13" y="18.5" width="6" height="10.5" rx="2.5" fill="#b3471f" />
      <Path d={ROOF} transform="translate(0 2.2)" stroke="#c7361b" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d={ROOF} stroke="#ff5b38" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </G>
  );
}

const BOARD = 'M16 5 29 11.5 16 18 3 11.5Z';

function Cap() {
  return (
    <G>
      <Path d="M8 14v7c0 2.8 3.6 5 8 5s8-2.2 8-5v-7l-8 4z" fill="#1c58c9" />
      <Path d={BOARD} transform="translate(0 2.4)" fill="#1c58c9" stroke="#1c58c9" strokeWidth={2.5} strokeLinejoin="round" />
      <Path d={BOARD} fill="#3d8cff" stroke="#3d8cff" strokeWidth={2.5} strokeLinejoin="round" />
      <Path d="M16 11.5l9 3.2V22" stroke="#ffc83d" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Circle cx="25" cy="23.5" r="2.4" fill="#ffc83d" />
    </G>
  );
}

const CUP = 'M9 4.5h14V12a7 7 0 0 1-14 0z';

function Trophy() {
  return (
    <G>
      <Path d="M9.5 7.5H7a3.2 3.2 0 0 0 0 6.4h3M22.5 7.5H25a3.2 3.2 0 0 1 0 6.4h-3" stroke="#d98b12" strokeWidth={2.6} strokeLinecap="round" fill="none" />
      <Rect x="13.5" y="17" width="5" height="7" rx="1.5" fill="#d98b12" />
      <Path d={CUP} transform="translate(0 2)" fill="#d98b12" />
      <Path d={CUP} fill="#ffc83d" />
      <Rect x="11.5" y="7" width="2.6" height="7" rx="1.3" fill="#fff3c4" />
      <Rect x="8" y="24" width="16" height="5" rx="2.2" fill="#8a4a24" />
      <Rect x="8" y="23" width="16" height="4" rx="2" fill="#b8652f" />
    </G>
  );
}
