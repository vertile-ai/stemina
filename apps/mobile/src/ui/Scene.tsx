// The full-bleed place behind a tab or screen (scene() in the redesign's gen.py). Island shows its painted art cropped per
// place and faded into the page; christmas shows one tall picture, the same on every tab and paler behind study content;
// dark and light draw glow gradients and the subject line art (pre-tinted in assets/scene by the look's ink). Absolutely positioned at the top of its parent: render it first.
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, LinearGradient as SvgLinear, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme, type Look } from '../theme';

export type Place = 'home' | 'learn' | 'arena' | 'match' | 'practice' | 'me' | 'settings';

const ART = {
  coast: require('../../../web/public/assets/island/coast.webp'),
  vista: require('../../../web/public/assets/island/vista.webp'),
  finish: require('../../../web/public/assets/island/finish.webp'),
  horizon: require('../../../web/public/assets/island/horizon.webp'),
  pool: require('../../../../design/shared/assets/christmas/pool.webp'),
  calm: require('../../../../design/shared/assets/christmas/pool-calm-phone.webp'),
  party: require('../../../../design/shared/assets/christmas/pool-party.webp'),
  sunrail: require('../../../web/public/assets/island/sunrail.webp'),
};

/** Painted art for skin tiles and the reveal. */
export const SKIN_ART = { island: ART.sunrail, christmas: ART.party, pool: ART.pool };

const LINES = {
  dark: {
    physics: require('../../assets/scene/physics-dark.webp'),
    chemistry: require('../../assets/scene/chemistry-dark.webp'),
    maths: require('../../assets/scene/maths-dark.webp'),
  },
  light: {
    physics: require('../../assets/scene/physics-light.webp'),
    chemistry: require('../../assets/scene/chemistry-light.webp'),
    maths: require('../../assets/scene/maths-light.webp'),
  },
};

/** Art, height (0 = the whole screen), horizontal crop in %, and the fade into the page: [top, height]. */
type Crop = { art: keyof typeof ART; h: number; x: number; fade?: [number, number] };
const ISLAND: Record<Place, Crop> = {
  home: { art: 'coast', h: 560, x: 64, fade: [440, 120] },
  learn: { art: 'vista', h: 0, x: 36 },
  arena: { art: 'finish', h: 470, x: 50, fade: [400, 70] },
  match: { art: 'finish', h: 380, x: 50 },
  practice: { art: 'horizon', h: 0, x: 42 },
  me: { art: 'vista', h: 420, x: 30, fade: [300, 120] },
  settings: { art: 'vista', h: 0, x: 30 },
};

/** Lights and baubles hang at the top and a small tree stands on the horizon; the rest is open sky and water, kept clear
 *  for content. `veil` washes the picture out below the lights, for pages to read and work on. */
const CHRISTMAS: Record<Place, { h: number; fade?: [number, number]; veil?: boolean }> = {
  home: { h: 560, fade: [440, 120] },
  learn: { h: 0, veil: true },
  arena: { h: 470, fade: [390, 80] },
  match: { h: 400 },
  practice: { h: 0, veil: true },
  me: { h: 420, fade: [300, 120] },
  settings: { h: 0 },
};
/** The picture's height over its width, and how far it is lifted (over its width) so the lights sit just under the status bar. */
const TALL = 1752 / 898, LIFT = 0.048;

const CLASSIC: Record<Place, { h: number; art: 'physics' | 'chemistry' | 'maths' }> = {
  home: { h: 560, art: 'physics' },
  learn: { h: 0, art: 'chemistry' },
  arena: { h: 470, art: 'physics' },
  match: { h: 400, art: 'physics' },
  practice: { h: 0, art: 'maths' },
  me: { h: 420, art: 'maths' },
  settings: { h: 0, art: 'maths' },
};

/** `look` overrides the current look (the new-skin reveal shows the skin it offers). */
export function Scene({ place, look: forced, height: own }: { place: Place; look?: Look; /** Overrides the place's own height. */ height?: number }) {
  const theme = useTheme();
  const look = forced ?? theme.look;
  const { width, height: screen } = useWindowDimensions();
  const { c } = theme;
  if (look === 'island' || look === 'christmas') {
    const xmas = look === 'christmas';
    const { h, fade } = xmas ? CHRISTMAS[place] : ISLAND[place];
    const height = own ?? (h || screen);
    return (
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={{ position: 'absolute', left: 0, right: 0, top: 0, height, overflow: 'hidden', backgroundColor: xmas ? c.bg : c.sky }}>
        {xmas ? (
          <Image source={ART.calm} style={{ width, height: width * TALL, marginTop: -width * LIFT }} contentFit="fill" transition={0} accessibilityIgnoresInvertColors />
        ) : (
          <Image source={ART[ISLAND[place].art]} style={{ width: '100%', height: '100%' }} contentFit="cover" contentPosition={{ left: `${ISLAND[place].x}%`, top: '50%' }}
            transition={0} accessibilityIgnoresInvertColors />
        )}
        {/* The picture ends above the bottom of a tall phone: melt its last edge into the page. */}
        {xmas && <LinearGradient colors={[`${c.bg}00`, c.bg]} style={{ position: 'absolute', left: 0, right: 0, top: width * (TALL - LIFT) - 160, height: 161 }} />}
        {xmas && CHRISTMAS[place].veil && <LinearGradient colors={[`${c.bg}00`, `${c.bg}80`, `${c.bg}b3`, c.bg]} locations={[0.07, 0.17, 0.5, 0.8]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: screen }} />}
        {fade && <LinearGradient colors={[`${c.bg}00`, c.bg]} style={{ position: 'absolute', left: 0, right: 0, top: fade[0], height: fade[1] }} />}
        {fade && <View style={{ position: 'absolute', left: 0, right: 0, top: fade[0] + fade[1], bottom: 0, backgroundColor: c.bg }} />}
      </View>
    );
  }
  const { h, art } = CLASSIC[place];
  const height = own ?? (h || screen);
  const dark = look === 'dark';
  const glows = dark
    ? [[0.5, 0.52, 0.9, 0.5, '#ff7a45', 0.28], [0.85, 0.05, 0.8, 0.45, '#7c5cff', 0.3], [0.05, 0.2, 0.7, 0.4, '#7c5cff', 0.2]] as const
    : [[0.5, 0.5, 0.9, 0.5, '#ff7a45', 0.2], [0.85, 0.05, 0.8, 0.45, '#7c5cff', 0.17]] as const;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: 0, right: 0, top: 0, height }}>
      <Svg width={width} height={height} style={{ position: 'absolute' }}>
        <Defs>
          {glows.map(([cx, cy, rx, ry, color, a], i) => (
            <RadialGradient key={i} id={`g${i}`} cx={cx * width} cy={cy * height} rx={rx * width} ry={ry * height} fx={cx * width} fy={cy * height} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={color} stopOpacity={a} />
              <Stop offset="0.7" stopColor={color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {glows.map((_, i) => <Rect key={i} x={0} y={0} width={width} height={height} fill={`url(#g${i})`} />)}
      </Svg>
      <Image source={LINES[look][art]} style={{ position: 'absolute', left: -70, right: -70, top: 40, height: Math.min(height, 400) }} contentFit="fill"
        transition={0} accessibilityIgnoresInvertColors />
    </View>
  );
}

/** The top of the scene over the status bar, so content scrolled under it does not cover the clock. Render it after
 * the scrolling content. Lines up with a Scene drawn at the top of the screen. */
export function TopStrip({ place }: { place: Place }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, overflow: 'hidden', backgroundColor: c.bg }}>
      <Scene place={place} />
    </View>
  );
}

/** The glowing stage a champion stands on in the dark and light arenas (the island and christmas art has its own). */
export function Podium({ width }: { width: number }) {
  const { look, c } = useTheme();
  const dark = look === 'dark';
  const h = width * 0.3;
  const edge = 9;
  const pad = 22;
  return (
    <Svg width={width + pad * 2} height={h + edge + pad * 2} style={{ marginHorizontal: -pad, marginVertical: -pad }} pointerEvents="none">
      <Defs>
        <RadialGradient id="glow" cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0.55" stopColor={c.brand} stopOpacity={0.5} />
          <Stop offset="1" stopColor={c.brand} stopOpacity={0} />
        </RadialGradient>
        <SvgLinear id="top" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={dark ? '#3a3b45' : '#ffffff'} />
          <Stop offset="1" stopColor={dark ? '#1c1d22' : '#ecece8'} />
        </SvgLinear>
      </Defs>
      <Ellipse cx={pad + width / 2} cy={pad + h / 2 + edge / 2} rx={width / 2 + pad} ry={h / 2 + pad} fill="url(#glow)" />
      <Ellipse cx={pad + width / 2} cy={pad + h / 2 + edge} rx={width / 2} ry={h / 2} fill={dark ? '#0b0b0e' : '#d8d8d2'} />
      <Ellipse cx={pad + width / 2} cy={pad + h / 2} rx={width / 2 - 1.5} ry={h / 2 - 1.5} fill="url(#top)" stroke={c.brand} strokeWidth={3} />
    </Svg>
  );
}
