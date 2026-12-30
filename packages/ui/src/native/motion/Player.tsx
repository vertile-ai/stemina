// An audio narration's controls on the phone, on the look's own device, drawn by the same scenes as the web's
// (../../motion/players.ts). It plays no sound: the owner keeps the audio and passes `playing` and `position`; between
// updates the picture and the time run on smoothly by themselves. Seeking is the motion Slider, so screen readers can
// adjust it.
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { ahead5, back5, bars, clock, type PlayerLook } from '../../motion/players';
import { useFrames, useSpring } from '../../motion/hooks';
import { tap } from '../Button';
import { Txt } from '../Txt';
import { SceneView, Stage } from './Scene';
import { Slider } from './Slider';

function Round({ label, size, onPress, onPressIn, onPressOut, children }: {
  label: string; size: number; onPress: () => void; onPressIn?: () => void; onPressOut?: () => void; children: ReactNode;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }} onPressIn={onPressIn} onPressOut={onPressOut}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {children}
    </Pressable>
  );
}

export function Player({ title, subtitle, playing, position, duration, onPlayingChange, onSeek, look = bars, style }: {
  title: string; subtitle?: string; playing: boolean;
  /** Seconds. */
  position: number; duration: number;
  onPlayingChange: (playing: boolean) => void; onSeek: (seconds: number) => void; look?: PlayerLook; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const [extra, setExtra] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => setExtra(0), [position, playing]);
  useFrames(playing && !still, (dt) => setExtra((e) => e + dt));
  const pos = Math.min(duration, position + (playing ? extra : 0));
  const on = useSpring(playing ? 1 : 0, still, { stiffness: 240, damping: 20 }).v;
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 }).v;
  const seek = (s: number) => onSeek(Math.min(duration, Math.max(0, s)));
  return (
    <Stage look={look.panel} style={[{ alignSelf: 'stretch', borderRadius: 24, gap: 12, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 28 }, style]}>
      <SceneView scene={look} frame={{ v: duration ? pos / duration : 0, n: duration, press: on, text: clock(pos) }} playing={playing || on > 0} />
      <View>
        <Txt size={16} weight="bold">{title}</Txt>
        {subtitle ? <Txt size={14} color="ink2">{subtitle}</Txt> : null}
      </View>
      <View>
        <Slider bare look={look.track} label={`Position in ${title}`} min={0} max={Math.max(1, Math.floor(duration))} step={5} value={Math.floor(pos)} onChange={seek}
          format={(s) => `${clock(s)} of ${clock(duration)}`} />
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Txt size={13} color="ink2" style={{ fontVariant: ['tabular-nums'] }}>{clock(pos)}</Txt>
          <Txt size={13} color="ink2" style={{ fontVariant: ['tabular-nums'] }}>-{clock(duration - Math.floor(pos))}</Txt>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 }}>
        <Round label="Back 5 seconds" size={44} onPress={() => seek(pos - 5)}><SceneView scene={back5} width={26} height={26} /></Round>
        <Round label={playing ? 'Pause' : 'Play'} size={60} onPress={() => onPlayingChange(!playing)} onPressIn={() => setHeld(true)} onPressOut={() => setHeld(false)}>
          <SceneView scene={look.key} frame={{ v: on, press }} width={60} height={60} />
        </Round>
        <Round label="Ahead 5 seconds" size={44} onPress={() => seek(pos + 5)}><SceneView scene={ahead5} width={26} height={26} /></Round>
      </View>
    </Stage>
  );
}
