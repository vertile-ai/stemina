// Draws a motion scene (../../motion/scene.ts) with react-native-svg. The picture is hidden from screen readers: the control
// around it carries the name and the value.
import { Fragment, useId, useState, type ReactNode } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, Ellipse, FeGaussianBlur, Filter, G, Image, LinearGradient, Path, RadialGradient, Rect, Stop, Text } from 'react-native-svg';
import { ends, necks, rect, type Frame, type Paint, type Scene, type Shape, type StageLook } from '../../motion/scene';
import { usePausedClock } from '../../motion/hooks';
import { font, ThemeContext, themeOf, useTheme } from '../theme';

const FACE = { mono: Platform.OS === 'ios' ? 'Menlo' : 'monospace', serif: Platform.OS === 'ios' ? 'Georgia' : 'serif' };
type Fonts = { sans: string; display: string };
function draw(shapes: Shape[], id: string, fonts: Fonts): ReactNode {
  return shapes.map((s, i) => {
    const key = `${id}-${i}`;
    if (s.k === 'g') {
      // The web melts a `goo` group with a filter; here its necks are drawn.
      const inner = draw(s.goo ? [...necks(s.c, s.goo), ...s.c] : s.c, key, fonts);
      const soft = s.blur;
      return (
        <Fragment key={s.t ? `${i}t` : i}>
          {soft ? (
            <Defs>
              <Filter id={`${key}f`} x="-50%" y="-50%" width="200%" height="200%">
                <FeGaussianBlur stdDeviation={soft} />
              </Filter>
            </Defs>
          ) : null}
          {s.clip ? <Defs><ClipPath id={key}><Path d={s.clip} /></ClipPath></Defs> : null}
          <G transform={s.t} opacity={s.o} filter={soft ? `url(#${key}f)` : undefined}>{s.clip ? <G clipPath={`url(#${key})`} clipRule="nonzero">{inner}</G> : inner}</G>
        </Fragment>
      );
    }
    const [fill, defs] = paint(s.fill, key);
    const [stroke, more] = paint(s.stroke, `${key}s`);
    const look = {
      fill, stroke: s.stroke && stroke, strokeWidth: s.sw, strokeLinecap: 'round', strokeLinejoin: 'round',
      strokeDasharray: s.dash, strokeDashoffset: s.dashOffset, opacity: s.o, transform: s.t,
    } as const;
    // react-native-svg keeps an old dash or transform when the next frame has none, so a shape that has one is never
    // reused for a shape that does not.
    return <Fragment key={`${i}${s.dash ? 'd' : ''}${s.t ? 't' : ''}`}>{defs}{more}{shape(s, look, fonts)}</Fragment>;
  });
}
function paint(p: Paint | undefined, id: string): [string, ReactNode] {
  if (!p) return ['none', null];
  if (typeof p === 'string') return [p, null];
  const stops = p.stops.map((s, i) => {
    const [color, at, o] = typeof s === 'string' ? [s, i / Math.max(1, p.stops.length - 1)] : s;
    return <Stop key={i} offset={at} stopColor={color} stopOpacity={o ?? 1} />;
  });
  return [`url(#${id})`, (
    <Defs>
      {'radial' in p
        ? <RadialGradient id={id} cx={p.x ?? 0.5} cy={p.y ?? 0.5} r={p.r ?? 0.5}>{stops}</RadialGradient>
        : <LinearGradient id={id} {...ends(p)}>{stops}</LinearGradient>}
    </Defs>
  )];
}
function shape(s: Exclude<Shape, { k: 'g' }>, look: object, fonts: Fonts) {
  switch (s.k) {
    // The native path reader ends the whole app on an unfinished path or a NaN, so such a path is left out.
    case 'path': return s.d.length < 5 || s.d.includes('NaN') ? null : <Path d={s.d} {...look} />;
    case 'circle': return <Circle cx={s.x} cy={s.y} r={s.r} {...look} />;
    case 'ellipse': return <Ellipse cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} {...look} />;
    case 'rect': return <Rect x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} {...look} />;
    case 'img': return <Image href={s.src as never} x={s.x} y={s.y} width={s.w} height={s.h} {...look} />;
    case 'text': return <Text x={s.x} y={s.y} fontSize={s.size} textAnchor={s.anchor} letterSpacing={s.spacing} fontWeight={s.face ? 'bold' : undefined}
      fontFamily={s.face ? FACE[s.face] : s.display ? fonts.display : fonts.sans} {...look}>{s.text}</Text>;
  }
}

export type FrameProps = Partial<Omit<Frame, 'w' | 'h' | 'c' | 'still'>>;
/** One frame of a scene. `t` defaults to a clock that runs only for scenes with `idle`, or while `playing`,
 *  and stops where it is. */
export function SceneView({ scene, frame = {}, playing, width, height, style }: {
  scene: Scene; frame?: FrameProps; playing?: boolean;
  /** Drawn size in pt; a scene with a natural size keeps its proportions. */
  width?: number; height?: number; style?: StyleProp<ViewStyle>;
}) {
  const id = useId();
  const { c, display } = useTheme();
  const still = useReducedMotion();
  const [measured, setMeasured] = useState(0);
  const clock = usePausedClock(!still && frame.t === undefined && !!(scene.idle || playing));
  const w = scene.w ?? width ?? measured;
  const outW = width ?? (scene.w ? (height ? (height * scene.w) / scene.h : scene.w) : undefined);
  const outH = height ?? (scene.w && width ? (width * scene.h) / scene.w : scene.h);
  // The web lets a shadow run past the scene's box; the phone cuts it at the canvas, so the canvas is larger than the box.
  const b = scene.bleed ?? 28;
  const k = outH / scene.h;
  const f: Frame = { v: 0, vel: 0, press: 0, over: 0, v2: 0, n: 0, text: '', img: {}, ...frame, t: still ? 0 : frame.t ?? clock, w, h: scene.h, c, still };
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ width: outW ?? '100%', height: outH }, style]}
      onLayout={outW === undefined ? (e) => setMeasured(e.nativeEvent.layout.width) : undefined}>
      {w > 0 && (
        <Svg width={(outW ?? w) + 2 * b * k} height={outH + 2 * b * k} viewBox={`${-b} ${-b} ${w + 2 * b} ${scene.h + 2 * b}`} style={{ position: 'absolute', left: -b * k, top: -b * k }}>
          {draw(scene.draw(f), id, { sans: font.bold, display })}
        </Svg>
      )}
    </View>
  );
}

/** A component on its scene's own background (`look.stage`). Its text and controls take the light or dark colours that are
 *  readable there, whatever look the app has. */
export function Stage({ look, style, children }: { look: StageLook; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const id = useId();
  const [[w, h], setSize] = useState([0, 0]);
  // The drawing gets its new size a moment after the box does, so the fill's last colour lies under it while the box grows.
  const last = typeof look.fill === 'string' ? look.fill : look.fill.stops[look.fill.stops.length - 1];
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: typeof last === 'string' ? last : last[0] }, style]} onLayout={(e) => setSize([e.nativeEvent.layout.width, e.nativeEvent.layout.height])}>
      {w > 0 && (
        <Svg width={w} height={h} style={{ position: 'absolute' }}>
          {draw([rect(0, 0, w, h, 0, { fill: look.fill }), ...(look.draw?.(w, h) ?? [])], id, { sans: font.bold, display: font.display })}
        </Svg>
      )}
      <ThemeContext.Provider value={themeOf(look.dark ? 'dark' : 'light')}>{children}</ThemeContext.Provider>
    </View>
  );
}
