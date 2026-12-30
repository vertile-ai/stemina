// Knobs on the phone, drawn by the same scenes as the web's (../../motion/knobs.ts). Turn by dragging around the knob, or
// up and down near its middle; each step gives a light tick. Screen readers get an adjustable control: swipe up or down.
import { haptic } from '../haptics';
import { useRef, useState } from 'react';
import { View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { dial, turnBy, type KnobLook } from '../../motion/knobs';
import { clamp } from '../../motion/scene';
import { useSpring } from '../../motion/hooks';
import { useBurst } from '../../motion/reactions';
import { Txt } from '../Txt';
import { HoldTouch } from './HoldTouch';
import { SceneView } from './Scene';

const tick = () => haptic('select');

/** One value on a knob. `look` picks the drawing (`knobs.dial`, `knobs.temperature` …); dial is the default. */
export function Knob({ value, onChange, label, min, max, step = 1, format = String, look = dial, fling, playing, bare, style }: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  min: number;
  max: number;
  step?: number;
  /** The value as read, with its unit. Default: the number. */
  format?: (n: number) => string;
  look?: KnobLook;
  /** A flick keeps it turning after release, slowing to a stop (`knobs.flywheel`). */
  fling?: boolean;
  /** The picture also moves by itself, as while a record plays. Without it, it moves only while turned. */
  playing?: boolean;
  /** Hide the label row; the label stays for screen readers. */
  bare?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const [held, setHeld] = useState(false);
  const [pull, setPull] = useState(0);
  const [coasting, setCoasting] = useState(false);
  const size = useRef(look.w);
  const drag = useRef({ raw: 0, angle: 0, x: 0, y: 0, time: 0, speed: 0, sent: value, x0: 0, y0: 0, k: 1 });
  const span = max - min;
  const v = useSpring((value - min) / span, still, coasting ? { stiffness: 30, damping: 11 } : { stiffness: 900, damping: 46 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 420, damping: 24 });
  const over = useSpring(still ? 0 : pull, still || held, { stiffness: 700, damping: 15 });
  // Reaching the end plays the look's finishing moment once (`f.v2` runs 0 to 1): a capsule drops, "MAX" pops up.
  const finish = useBurst(value === max, undefined, still, 900);
  const text = format(value);

  const set = (n: number) => {
    const next = clamp(Number((min + Math.round((n - min) / step) * step).toFixed(6)), min, max);
    if (next !== drag.current.sent) { drag.current.sent = next; tick(); onChange(next); }
  };
  // Degrees, 0 straight up and clockwise, as the scenes count them.
  const angleOf = (x: number, y: number) => (Math.atan2(x - drag.current.x0, drag.current.y0 - y) * 180) / Math.PI;

  const grant = (e: GestureResponderEvent) => {
    const { pageX, pageY, locationX, locationY, timestamp } = e.nativeEvent;
    const k = size.current / look.w;
    const [cx, cy] = look.centre ?? [look.w / 2, look.h / 2];
    // The knob's middle on the page, from where the finger is inside the view.
    const x0 = pageX - locationX + cx * k;
    const y0 = pageY - locationY + cy * k;
    drag.current = { raw: value, angle: 0, x: pageX, y: pageY, time: timestamp, speed: 0, sent: value, x0, y0, k };
    drag.current.angle = angleOf(pageX, pageY);
    setHeld(true);
    setCoasting(false);
  };
  const moveTo = (e: GestureResponderEvent) => {
    const { pageX, pageY, timestamp } = e.nativeEvent;
    const d = drag.current;
    const a = angleOf(pageX, pageY);
    const turned = ((a - d.angle + 540) % 360) - 180;
    const dv = turnBy(pageX - d.x0, pageY - d.y0, pageX - d.x, pageY - d.y, d.k, turned, look.sweep) * span;
    const dt = (timestamp - d.time) / 1000;
    if (dt > 0) d.speed = d.speed * 0.6 + (dv / dt) * 0.4;
    // Past an end the knob only bends a little, and turning back moves it again at once.
    d.raw = clamp(d.raw + dv, min - span * 0.25, max + span * 0.25);
    d.angle = a;
    d.x = pageX;
    d.y = pageY;
    d.time = timestamp;
    const out = d.raw < min ? d.raw - min : d.raw > max ? d.raw - max : 0;
    setPull(Math.sign(out) * (1 - Math.exp(-Math.abs(out) / (span * 0.08))));
    set(d.raw);
  };
  const end = () => {
    setHeld(false);
    setPull(0);
    const d = drag.current;
    if (fling && !still && Math.abs(d.speed) > span * 0.3) { setCoasting(true); set(d.raw + d.speed * 0.5); }
  };

  return (
    <View style={[{ alignItems: 'center', gap: 8 }, style]}>
      <HoldTouch>
        <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min, max, now: value, text }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => { drag.current.sent = value; set(value + (e.nativeEvent.actionName === 'increment' ? step : -step)); }}
          onLayout={(e) => { size.current = e.nativeEvent.layout.width; }}
          onStartShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={grant} onResponderMove={moveTo} onResponderRelease={end} onResponderTerminate={end}>
          {/* Touches land on the knob itself, so `locationX/Y` count from its corner and not from a shape's. */}
          <View pointerEvents="none"><SceneView scene={look} playing={playing || held || coasting} frame={{ v: v.v, vel: v.vel, press: press.v, over: over.v, v2: finish, n: span / step, text }} /></View>
        </View>
      </HoldTouch>
      {!bare && (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', gap: 8 }}>
          <Txt size={14} color="ink2">{label}</Txt>
          {!look.showsValue && <Txt size={14} weight="bold" style={{ fontVariant: ['tabular-nums'] }}>{text}</Txt>}
        </View>
      )}
    </View>
  );
}
