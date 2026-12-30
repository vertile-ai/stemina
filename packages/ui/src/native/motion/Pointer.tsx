// Pointer and text on the phone, drawn by the same scenes as the web's (../../motion/pointer.ts). <PointerPad> follows the
// finger while it is down (or a point the caller gives, such as a text caret) and moves the point by itself the rest of
// the time, a slow demonstration; a short touch is a tap. <KeyedText> rolls text in character by character.
import { haptic } from '../haptics';
import { useEffect, useRef, useState } from 'react';
import { View, type GestureResponderEvent, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { buddy, demoPoint, rollIn, rollMs } from '../../motion/pointer';
import type { Scene } from '../../motion/scene';
import { useOnce, usePausedClock, useSpring } from '../../motion/hooks';
import { Txt, type TxtProps } from '../Txt';
import { SceneView } from './Scene';

/** `label` names the pad for screen readers; `text` reaches the scene (the word for `pointer.squash`). */
export function PointerPad({ look = buddy, label, text = '', at, onTap, style }: {
  look?: Scene; label: string; text?: string;
  /** A point to look at instead of the finger, each 0 to 1. */
  at?: [number, number];
  onTap?: (taps: number) => void; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const size = useRef({ w: 1, h: 1 });
  const from = useRef({ x: 0, y: 0 });
  const [p, setP] = useState<[number, number]>([0.5, 0.5]);
  const [down, setDown] = useState(false);
  const [taps, setTaps] = useState(0);
  const demo = !still && !down && !at;
  const clock = usePausedClock(demo);
  const [x, y] = at ?? (demo ? demoPoint(clock) : p);
  const sx = useSpring(x, still, { stiffness: 160, damping: 18 });
  const sy = useSpring(y, still, { stiffness: 160, damping: 18 });
  const press = useSpring(down || at ? 1 : demo ? 0.8 : 0, still, { stiffness: 220, damping: 20 });
  const k = useOnce(taps || null, 600, still);
  const over = k < 1 ? Math.sin(k * Math.PI * 3) * (1 - k) : 0;
  const follow = (e: GestureResponderEvent) => {
    const { locationX: lx, locationY: ly } = e.nativeEvent;
    setP([Math.min(1, Math.max(0, lx / size.current.w)), Math.min(1, Math.max(0, ly / size.current.h))]);
  };
  const tapped = () => {
    haptic('light');
    setTaps(taps + 1);
    onTap?.(taps + 1);
  };
  return (
    <View accessible accessibilityRole="button" accessibilityLabel={label} onAccessibilityTap={tapped}
      onLayout={(e) => { size.current = { w: e.nativeEvent.layout.width || 1, h: e.nativeEvent.layout.height || 1 }; }}
      onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => { from.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }; setDown(true); follow(e); }} onResponderMove={follow}
      onResponderRelease={(e) => { setDown(false); if (Math.hypot(e.nativeEvent.pageX - from.current.x, e.nativeEvent.pageY - from.current.y) < 10) tapped(); }}
      onResponderTerminate={() => setDown(false)} style={[{ alignSelf: 'stretch' }, style]}>
      <SceneView scene={look} frame={{ v: sx.v, v2: sy.v, vel: sx.vel, press: press.v, over, n: taps, text }} />
    </View>
  );
}

/** Text whose characters roll up into place one after another. Change `run` to roll it again. Screen readers get the
 *  whole text at once. Takes Txt's props for the face and size. */
export function KeyedText({ text, run, style, ...txt }: { text: string; run?: unknown; style?: StyleProp<TextStyle> } & Omit<TxtProps, 'children' | 'style'>) {
  const still = useReducedMotion();
  // Starts empty, so the text also rolls in when it first appears.
  const [shown, setShown] = useState(false);
  useEffect(() => setShown(true), []);
  const k = useOnce(shown ? `${String(run)}|${text}` : null, rollMs(text.length), still);
  const words = text.split(/(?<= )/);
  const starts = words.map((_, w) => [...words.slice(0, w).join('')].length);
  const n = [...text].length;
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={text} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {/* Words stay whole, so a line breaks only between them. */}
      {words.map((word, w) => (
        <View key={w} style={{ flexDirection: 'row' }}>
          {[...word].map((ch, j) => {
            const r = rollIn(k, starts[w] + j, n);
            return <Txt key={j} {...txt} style={[style, { opacity: r.o, transform: [{ translateY: r.y * (txt.size ?? 16) }, { rotate: `${r.deg}deg` }] }]}>{ch}</Txt>;
          })}
        </View>
      ))}
    </View>
  );
}
