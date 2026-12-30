// Timers and clocks on the phone, drawn by the same scenes as the web's (../../motion/timers.ts). The caller owns the time
// and sends whole seconds. A timer reads as a timer to screen readers and speaks only at a few moments (halfway, 10 s,
// 5 s, the end), never each second.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { dayTime, FINISH, fuse, timeText, timerNews, useSmoothSeconds, wall, type ClockLook } from '../../motion/timers';
import type { Scene } from '../../motion/scene';
import { useOnce } from '../../motion/hooks';
import { SceneView } from './Scene';

/** A countdown: `seconds` left of `total`. `fuse` is the default look. When it reaches 0 the look plays its finish. */
export function Timer({ seconds, total, label, look = fuse, running = true, style }: {
  seconds: number; total: number; label: string; look?: Scene;
  /** False while paused or not started, so the picture waits. */
  running?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const shown = useSmoothSeconds(seconds, running, still);
  const text = timeText(seconds, total);
  const finish = useOnce(seconds <= 0 && shown <= 0 ? 1 : 0, FINISH, still);
  useEffect(() => { const n = timerNews(seconds, total); if (n) AccessibilityInfo.announceForAccessibility(`${label}: ${n}`); }, [seconds, total, label]);
  return (
    <View accessible accessibilityRole="timer" accessibilityLabel={label} accessibilityValue={{ text }} style={[{ alignItems: 'center' }, look.w ? null : { alignSelf: 'stretch' }, style]}>
      <SceneView scene={look} playing={finish > 0 && finish < 1} frame={{ v: shown / total, n: seconds, text, v2: finish }} />
    </View>
  );
}

/** A clock showing `time`. Send a new Date each second for it to tick; a bigger step shows the time passing. */
export function Clock({ time, label = 'Time', look = wall, style }: {
  time: Date; label?: string; look?: ClockLook; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const { n, text } = dayTime(time);
  const last = useRef(n);
  const [prev, setPrev] = useState(n);
  // The scene animates from the previous reading to this one.
  useEffect(() => { setPrev(last.current); last.current = n; }, [n]);
  const k = useOnce(n + 1, look.ms ?? 900, still);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${label}, ${text}`} style={[{ alignItems: 'center' }, style]}>
      <SceneView scene={look} frame={{ n, v2: prev, v: k, text }} />
    </View>
  );
}
