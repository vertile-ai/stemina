// Charts that draw in and can be read point by point, on the phone (../../motion/charts.ts draws them, title and picked
// value included, as on the web).
// Drag a finger along a line to read it, with a light tick at each point; tap a bar. VoiceOver hears every value in the
// chart's label and moves the picked point by swiping up or down.
import { haptic } from '../haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { bars, curve, indexAt, type ChartData, type ChartLook } from '../../motion/charts';
import { useOnce, useSpring } from '../../motion/hooks';
import { easeInOut, lerp, type Scene } from '../../motion/scene';
import { HoldTouch } from './HoldTouch';
import { SceneView } from './Scene';

export interface Point { label: string; value: number }
const toText = (n: number) => n.toLocaleString();
const tick = () => haptic('select');

function useDrawIn(still: boolean) {
  const [run, setRun] = useState(0);
  useEffect(() => setRun(1), []);
  return useOnce(run, 900, still);
}
/** Values that glide to new data instead of jumping. Point counts must match; a new count starts fresh. */
function useMorph(values: number[], still: boolean) {
  const [m, setM] = useState({ from: values, to: values, n: 0 });
  if (m.to !== values && m.to.join() !== values.join()) setM({ from: m.to, to: values, n: m.n + 1 });
  const k = easeInOut(useOnce(m.n, 520, still));
  return m.from.length === values.length && m.n ? values.map((v, i) => lerp(m.from[i], v, k)) : values;
}
const asScene = (look: ChartLook, d: ChartData): Scene => ({ h: look.h, bleed: look.bleed, draw: (f) => look.plot(f, d) });
const summary = (label: string, data: Point[], format: (n: number) => string) => `${label}. ${data.map((p) => `${p.label} ${format(p.value)}`).join(', ')}`;

/** A line (`charts.curve` or `charts.lines`) with its title and the picked value on its panel. New data moves the line to its new shape. */
export function LineChart({ data, label, look = curve, format = toText, style }: { data: Point[]; label: string; look?: ChartLook; format?: (n: number) => string; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const w = useRef(320);
  const [at, setAt] = useState(data.length - 1);
  const [drag, setDrag] = useState<number | null>(null);
  const from = useRef(at);
  const values = useMorph(useMemo(() => data.map((p) => p.value), [data]), still);
  const drawn = useDrawIn(still);
  const i = Math.min(at, data.length - 1);
  const pos = useSpring(i, still || drag !== null, { stiffness: 420, damping: 32 });
  const press = useSpring(drag !== null ? 1 : 0, still);
  const scene = useMemo(() => asScene(look, { values, labels: data.map((p) => p.label), title: label }), [look, values, data, label]);
  const read = (e: GestureResponderEvent) => {
    const x = indexAt(e.nativeEvent.locationX, w.current, data.length);
    setDrag(x);
    if (Math.round(x) !== i) { tick(); setAt(Math.round(x)); }
  };
  const step = (by: number) => setAt(Math.max(0, Math.min(data.length - 1, i + by)));
  return (
    <View style={[{ alignSelf: 'stretch' }, style]}>
      <HoldTouch sideways>
      <View accessible accessibilityRole="adjustable" accessibilityLabel={summary(label, data, format)} accessibilityValue={{ text: `${data[i].label}: ${format(data[i].value)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={(e) => { w.current = e.nativeEvent.layout.width; }} onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => { from.current = i; read(e); }} onResponderMove={read} onResponderRelease={() => setDrag(null)} onResponderTerminate={() => { setDrag(null); setAt(from.current); }}>
        <SceneView scene={scene} frame={{ v: drawn, v2: drag ?? pos.v, press: press.v, text: format(data[i].value) }} />
      </View>
      </HoldTouch>
    </View>
  );
}

/** Bars that grow one after another; tap a bar to pick it and read its value. */
export function BarChart({ data, label, look = bars, format = toText, style }: { data: Point[]; label: string; look?: ChartLook; format?: (n: number) => string; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const [at, setAt] = useState(() => data.reduce((m, p, k) => (p.value > data[m].value ? k : m), 0));
  const drawn = useDrawIn(still);
  const pos = useSpring(at, still, { stiffness: 380, damping: 28 });
  const scene = useMemo(() => asScene(look, { values: data.map((p) => p.value), labels: data.map((p) => p.label), title: label }), [look, data, label]);
  return (
    <View style={style}>
      <View accessibilityRole="radiogroup" accessibilityLabel={label}>
        <SceneView scene={scene} frame={{ v: drawn, v2: pos.v, text: format(data[at].value) }} />
        <View style={{ position: 'absolute', left: 10, right: 10, top: 0, bottom: 0, flexDirection: 'row' }}>
          {data.map((p, k) => (
            <Pressable key={p.label} accessibilityRole="radio" accessibilityLabel={`${p.label}: ${format(p.value)}`} accessibilityState={{ checked: k === at }}
              onPress={() => { if (k !== at) { tick(); setAt(k); } }} style={{ flex: 1 }} />
          ))}
        </View>
      </View>
    </View>
  );
}
