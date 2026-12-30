// Inputs that answer every key and tap, on the phone. Real TextInputs underneath (number pad, one-time code autofill,
// dictation work as iOS gives them); checkboxes, radios and wheels say their role and state to VoiceOver. The materials
// (code cells, keycaps, the display, day cards, checks, panels and keyboards) are the scenes in ../../motion/inputs.ts and
// ../../motion/keyboards.ts, the same as on the web. With reduced motion everything lands at once.
import { haptic } from '../haptics';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, TextInput, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  FadeIn, FadeInLeft, FadeInRight, FadeInUp, FadeOut, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useOnce, useSpring } from '../../motion/hooks';
import {
  addDays, codeCells, companion, countTone, day, dayBead, dayCard, fullDate, keyAt, keycap, lcd, matches, monthGrid, monthName, radioDot, sameDay, tickBox, weekday, WEEKDAYS,
  type FieldLook, type KeyboardLook, type SearchItem,
} from '../../motion/inputs';
import type { Scene, StageLook } from '../../motion/scene';
import { IconButton } from '../Button';
import { Icon } from '../Icon';
import { Txt } from '../Txt';
import { font, themeOf, useTheme } from '../theme';
import { RollingNumber } from './Counter';
import { HoldTouch } from './HoldTouch';
import { SceneView, Stage } from './Scene';

const tick = () => haptic('select');
const SPRING = { mass: 1, stiffness: 320, damping: 26 };

/** On its material panel when there is one. */
function On({ look, style, children }: { look?: StageLook; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  return look ? <Stage look={look} style={style}>{children}</Stage> : <View style={style}>{children}</View>;
}
/** A text field's own style: a plain box, or bare text when its look draws the well. */
function useField(look?: FieldLook) {
  const theme = useTheme();
  // Colours that read on the well, whatever look the app has.
  const { c } = look?.well ? themeOf(look.well.dark ? 'dark' : 'light') : theme;
  // The ring lies on the card round the well.
  const { c: around } = look?.card ? themeOf(look.card.dark ? 'dark' : 'light') : theme;
  const [focus, setFocus] = useState(false);
  return {
    focus,
    c,
    // The caret in the theme's ink, not iOS's default blue (dark on a dark well).
    props: { onFocus: () => setFocus(true), onBlur: () => setFocus(false), placeholderTextColor: c.muted, selectionColor: c.brandInk, cursorColor: c.brandInk },
    style: look
      ? { minHeight: 48, paddingHorizontal: 12, fontFamily: font.regular, fontSize: 16, color: c.ink }
      : { minHeight: 48, borderRadius: 12, borderWidth: 2, borderColor: focus ? c.ink2 : c.line, backgroundColor: c.surface, paddingHorizontal: 12, fontFamily: font.regular, fontSize: 16, color: c.ink },
    /** A ring round a drawn well while it has focus. Only its colour changes: on iOS an outline that appears on a clipped
     *  view moves its children to a new parent, and the text field loses the focus it just got. */
    ring: look ? { borderRadius: look.round, outlineWidth: 2, outlineOffset: 2, outlineColor: focus ? around.ink : 'transparent' } : undefined,
  };
}

/** Cells of dark glass for a one-time code. A ring waits on the next cell; each digit lights its cell's rim, and when the
 *  code is full a light runs across and the frame turns rainbow. */
export function CodeInput({ value, onChange, label, length = 6 }: { value: string; onChange: (code: string) => void; label: string; length?: number }) {
  const still = useReducedMotion();
  const [focus, setFocus] = useState(false);
  const done = useSpring(value.length === length ? 1 : 0, still, { stiffness: 60, damping: 14 });
  const lit = useSpring(focus ? 1 : 0, still, { stiffness: 400, damping: 30 });
  const pulse = useOnce(value.length || undefined, 300, still);
  return (
    <View style={{ gap: 8, alignSelf: 'stretch' }}>
      <Txt size={14} color="ink2">{label}</Txt>
      <View>
        <SceneView scene={codeCells} frame={{ text: value, n: length, v: done.v, v2: lit.v, press: value && pulse < 1 ? 1 - pulse : 0 }} />
        <TextInput value={value} onChangeText={(t) => { tick(); onChange(t.replace(/\D/g, '').slice(0, length)); }} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp"
          maxLength={length} accessibilityLabel={label} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} caretHidden
          style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 70, opacity: 0.02, color: 'transparent' }} />
      </View>
    </View>
  );
}

/** A search field whose results unfold under it while it has focus. Rows that stop matching fade away and the others slide
 *  up; the count rolls. Tap a row to pick it. `look` draws the field and its panel. */
export function SearchField({ value, onChange, items, onPick, label, placeholder = 'Search', look, remote, note }: {
  value: string; onChange: (q: string) => void; items: SearchItem[]; onPick: (item: SearchItem) => void; label: string; placeholder?: string; look?: FieldLook;
  /** `items` are a server's answer: every one is shown, in its order. It also finds other spellings and near names, which
   *  a second filter here would drop. No count, as the server caps the list, and Return picks nothing. */
  remote?: boolean;
  /** With `remote`: what follows the rows in their panel, such as a message or another choice. */
  note?: ReactNode;
}) {
  const { c, dark } = useTheme();
  const still = useReducedMotion();
  const f = useField(look);
  const shown = remote ? items : items.filter((it) => matches(it, value));
  // A server's answer can reorder every row at once: it takes the old one's place, as rows sliding through each other blur.
  const calm = still || !!remote;
  const hop = useSharedValue(0);
  useEffect(() => { hop.value = still ? 0 : withSequence(withTiming(1, { duration: 120 }), withSpring(0, SPRING)); }, [f.focus]); // eslint-disable-line react-hooks/exhaustive-deps -- a hop when focus changes
  const icon = useAnimatedStyle(() => ({ transform: [{ rotate: `${-12 * hop.value}deg` }, { scale: 1 + 0.15 * hop.value }] }));
  const [picks, setPicks] = useState(0);
  const payoff = useOnce(picks, 900, still);
  const pick = (it: SearchItem) => { tick(); onPick(it); setPicks((n) => n + 1); };
  // A well with a shadow drops onto it while it has focus.
  const sink = useSharedValue(0);
  useEffect(() => { sink.value = still ? (f.focus ? 1 : 0) : withTiming(f.focus ? 1 : 0, { duration: 150 }); }, [f.focus]); // eslint-disable-line react-hooks/exhaustive-deps -- follows focus
  const drop = useAnimatedStyle(() => ({ transform: [{ translateX: sink.value * 6 }, { translateY: sink.value * 6 }] }));
  const well = (
    <On look={f.focus && look?.lit ? look.lit : look?.well} style={look?.shadow ? { borderRadius: 4 } : f.ring}>
      <TextInput {...f.props} value={value} onChangeText={onChange} placeholder={placeholder} accessibilityLabel={label} returnKeyType="search"
        keyboardAppearance={dark ? 'dark' : 'light'} autoCorrect={!remote} onSubmitEditing={() => !remote && shown[0] && pick(shown[0])} style={[f.style, { paddingLeft: 44, paddingRight: remote ? 48 : 104 }]} />
      {/* Our own clear button: iOS's native one is nearly invisible on a dark field. */}
      {remote && !!value && (
        <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel="Clear text" hitSlop={4}
          style={{ position: 'absolute', right: 2, top: 0, bottom: 0, width: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="cancel" size={20} color="muted" />
        </Pressable>
      )}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 12, top: 12 }, icon]}><Icon name="search" color={f.focus ? 'ink' : 'muted'} /></Animated.View>
      {!remote && <View pointerEvents="none" style={{ position: 'absolute', right: 12, top: 14, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: f.c.track, borderRadius: 999, paddingHorizontal: 8 }}>
        <RollingNumber value={shown.length} size={13} />
        <Txt size={13} weight="bold" color="ink2">{shown.length === 1 ? 'result' : 'results'}</Txt>
      </View>}
    </On>
  );
  return (
    <On look={look?.card} style={[{ alignSelf: 'stretch' }, look?.card && { borderRadius: 24, padding: 16, paddingBottom: 20 }]}>
      {look?.payoff ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 4, zIndex: 1 }}><SceneView scene={look.payoff} frame={{ v: payoff }} /></View> : null}
      {look?.shadow ? (
        <View style={{ marginRight: 6, marginBottom: 6 }}>
          <Stage look={look.shadow} style={{ position: 'absolute', left: 6, top: 6, right: -6, bottom: -6, borderRadius: 4 }} />
          <Animated.View style={drop}>{well}</Animated.View>
        </View>
      ) : well}
      {(remote ? shown.length || note : f.focus || value) ? (
        <Animated.View entering={calm ? undefined : FadeIn.duration(180)} style={remote ? { marginTop: 8, borderRadius: 16, borderWidth: 2, borderColor: c.line, backgroundColor: c.surface, overflow: 'hidden' } : { paddingTop: 6 }}>
          {shown.map((it, i) => (
            <Animated.View key={it.id} entering={calm ? undefined : look?.strips ? FadeInUp.delay(i * 60).springify().mass(1).damping(18) : FadeIn.duration(180)} exiting={calm ? undefined : FadeOut.duration(140)} layout={calm ? undefined : LinearTransition.springify().mass(1).damping(22)}>
              <Pressable accessibilityRole="button" onPress={() => pick(it)} style={({ pressed }) => (remote ? { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: pressed ? c.selected : c.surface } : {
                minHeight: 44, borderRadius: look?.strips ? 4 : 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                ...(look?.strips ? { borderWidth: 2, borderColor: c.ink, backgroundColor: c.surface, marginBottom: 6, transform: [{ translateX: pressed ? 4 : 0 }] } : { backgroundColor: pressed ? c.track : 'transparent' }),
              })}>
                {remote ? <Txt size={14} weight="semibold">{it.label}</Txt> : <Txt size={15} numberOfLines={1} style={{ flexShrink: 1 }}>{it.label}</Txt>}
                {it.hint ? <Txt size={remote ? 12 : 13} color="muted">{it.hint}</Txt> : null}
              </Pressable>
            </Animated.View>
          ))}
          {remote ? note : !shown.length ? <Txt size={14} color="ink2" style={{ padding: 12 }}>Nothing matches “{value}”.</Txt> : null}
        </Animated.View>
      ) : null}
    </On>
  );
}

function DayCard({ d, me }: { d: Date; me: boolean }) {
  const still = useReducedMotion();
  const v = useSpring(me ? 1 : 0, still, { stiffness: 300, damping: 18 });
  return <SceneView scene={dayCard} frame={{ v: v.v, text: `${weekday(d)} ${d.getDate()}` }} />;
}
const CARD = 62;
/** Days on paper cards along a gentle arc. The chosen day lifts in the middle in a red frame; drag the strip and let go to
 *  land on a day, or tap one. VoiceOver: swipe up or down to move a day. */
export function DateStrip({ value, onChange, label }: { value: Date; onChange: (d: Date) => void; label: string }) {
  const still = useReducedMotion();
  const [width, setWidth] = useState(320);
  const start = useRef(0);
  const today = day(value);
  // The day in the middle while a finger drags, as an offset from `value`: it is lifted at once, not on release.
  const [mid, setMid] = useState(0);
  const shift = useSharedValue(0);
  const drag = useSharedValue(0);
  // Cards sit at their offset in days from `value`; the row slides by the day change, then springs home.
  const prev = useRef(today);
  useEffect(() => {
    const by = Math.round((today.getTime() - prev.current.getTime()) / 864e5);
    prev.current = today;
    if (!by || still) return;
    shift.value = by * CARD + shift.value;
    shift.value = withSpring(0, { mass: 1, stiffness: 180, damping: 22 });
  }, [today.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps -- slides on a new day only
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value + drag.value }] }));
  const move = (e: GestureResponderEvent) => {
    drag.value = e.nativeEvent.pageX - start.current;
    const at = -Math.round(drag.value / CARD);
    if (at !== mid) { tick(); setMid(at); }
  };
  const end = (e: GestureResponderEvent) => {
    const dx = e.nativeEvent.pageX - start.current;
    const by = -Math.round(dx / CARD);
    drag.value = 0;
    setMid(0);
    // The new day's effect adds the day change, so the cards stay where the finger left them and then spring home.
    shift.value = dx;
    if (by) onChange(addDays(today, by)); else shift.value = still ? 0 : withSpring(0, SPRING);
  };
  // The page took the touch (an up or down swipe): put the strip back where it was.
  const undo = () => {
    shift.value = drag.value;
    drag.value = 0;
    setMid(0);
    shift.value = still ? 0 : withSpring(0, SPRING);
  };
  return (
    <HoldTouch sideways style={{ alignSelf: 'stretch' }}>
      <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: fullDate(today) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => onChange(addDays(today, e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)} onTouchStart={(e) => { start.current = e.nativeEvent.pageX; }}
        // Taps go to the day cards; a sideways move takes the touch from them and drags the strip.
        onMoveShouldSetResponderCapture={(e) => Math.abs(e.nativeEvent.pageX - start.current) > 6} onResponderMove={move} onResponderRelease={end} onResponderTerminate={undo}
        style={{ height: 128, overflow: 'hidden' }}>
        <Animated.View style={[{ position: 'absolute', top: 20, left: width / 2 - CARD / 2 }, row]}>
          {Array.from({ length: 13 }, (_, k) => {
            const off = k - 6;
            const d = addDays(today, off);
            const far = Math.min(3, Math.abs(off - mid));
            const me = off === mid;
            return (
              <Pressable key={d.getTime()} onPress={() => { if (!me) { tick(); onChange(d); } }} importantForAccessibility="no"
                style={{ position: 'absolute', left: off * CARD, width: CARD, alignItems: 'center' }}>
                <View style={{ opacity: 1 - far * 0.1, transform: [{ translateY: me ? -8 : far * far * 2.5 }, { rotate: `${(off - mid) * 3}deg` }, { scale: me ? 1.12 : 1 - far * 0.06 }] }}>
                  <DayCard d={d} me={me} />
                </View>
              </Pressable>
            );
          })}
        </Animated.View>
      </View>
    </HoldTouch>
  );
}

function Bead({ on }: { on: boolean }) {
  const still = useReducedMotion();
  const v = useSpring(on ? 1 : 0, still, { stiffness: 420, damping: 16 });
  return v.v > 0.01 ? <SceneView scene={dayBead} frame={{ v: v.v }} style={{ position: 'absolute' }} /> : null;
}
/** A month of days. The chosen day sits in a glass bead that pops in; the arrows bring the next month in from the side it
 *  comes from. `surface` is its panel. */
export function MonthCalendar({ value, onChange, today = new Date(), surface }: { value: Date; onChange: (d: Date) => void; today?: Date; surface?: StageLook }) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const [month, setMonth] = useState(() => new Date(value.getFullYear(), value.getMonth(), 1));
  const [from, setFrom] = useState(0);
  const go = (by: number) => { tick(); setFrom(by); setMonth((m) => new Date(m.getFullYear(), m.getMonth() + by, 1)); };
  const days = monthGrid(month.getFullYear(), month.getMonth());
  return (
    <On look={surface} style={[{ overflow: 'hidden', alignSelf: 'stretch' }, surface && { borderRadius: 24, paddingHorizontal: 10, paddingTop: 6, paddingBottom: 16 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton icon="chevron_left" label="Previous month" tone="plain" onPress={() => go(-1)} />
        <Txt size={16} weight="bold" accessibilityLiveRegion="polite">{monthName(month)}</Txt>
        <IconButton icon="chevron_right" label="Next month" tone="plain" onPress={() => go(1)} />
      </View>
      <Animated.View key={month.getTime()} entering={still || !from ? undefined : (from > 0 ? FadeInRight : FadeInLeft).duration(260)}>
        <View style={{ flexDirection: 'row' }}>
          {WEEKDAYS.map((w) => <Txt key={w} size={12} weight="bold" color="muted" style={{ flex: 1, textAlign: 'center', paddingVertical: 4 }}>{w.slice(0, 2)}</Txt>)}
        </View>
        {[0, 1, 2, 3, 4, 5].map((r) => (
          <View key={r} style={{ flexDirection: 'row' }}>
            {days.slice(r * 7, r * 7 + 7).map((d) => {
              const me = sameDay(d, value);
              const now = sameDay(d, today);
              const out = d.getMonth() !== month.getMonth();
              return (
                <Pressable key={d.getTime()} accessibilityRole="button" accessibilityLabel={fullDate(d)} accessibilityState={{ selected: me }}
                  onPress={() => { tick(); onChange(d); }} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <Bead on={me} />
                  <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: now && !me ? 2 : 0, borderColor: c.ink2 }}>
                    <Txt size={15} weight={me || now ? 'bold' : 'regular'} color={me || now ? 'ink' : out ? 'muted' : 'ink2'}>{d.getDate()}</Txt>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </Animated.View>
    </On>
  );
}

function WheelRow({ text, i, p, row, big }: { text: string; i: number; p: SharedValue<number>; row: number; big?: boolean }) {
  const style = useAnimatedStyle(() => {
    const d = i - p.value;
    const a = Math.abs(d);
    return { opacity: a > (big ? 1.7 : 3) ? 0 : Math.max(0, 1 - a * 0.32), transform: [{ translateY: d * row }, { scale: 1 - Math.min(1, a) * 0.18 - a * 0.04 }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 100 - row / 2, height: row, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Txt size={big ? 30 : 18} weight="bold">{text}</Txt>
    </Animated.View>
  );
}

/** A wheel of options to drag; it settles on the nearest one with a tick. Rows shrink and fade away from the middle.
 *  `surface` is its housing; `big` sets the rows in large figures. */
export function WheelPicker({ options, value, onChange, label, surface, big }: { options: string[]; value: number; onChange: (i: number) => void; label: string; surface?: StageLook; big?: boolean }) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const row = big ? 48 : 40;
  const p = useSharedValue(value);
  const start = useRef({ y: 0, at: value });
  const live = useRef(value);
  useEffect(() => { p.value = still ? value : withSpring(value, { mass: 1, stiffness: 260, damping: 26 }); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps -- follows the value
  const clampI = (i: number) => Math.max(0, Math.min(options.length - 1, i));
  const set = (i: number) => { const n = clampI(Math.round(i)); if (n !== value) { tick(); onChange(n); } else p.value = still ? n : withSpring(n, SPRING); };
  const move = (e: GestureResponderEvent) => {
    const at = clampI(start.current.at - (e.nativeEvent.pageY - start.current.y) / row);
    p.value = at;
    if (Math.round(at) !== live.current) { live.current = Math.round(at); tick(); }
  };
  const rows = options.map((o, i) => (Math.abs(i - value) < 8 ? <WheelRow key={i} text={o} i={i} p={p} row={row} big={big} /> : null));
  return (
    // HoldTouch keeps the page still while the wheel is dragged.
    <HoldTouch style={{ flex: 1, alignSelf: 'stretch' }}>
      <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: options[value] }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => { start.current = { y: e.nativeEvent.pageY, at: p.value }; live.current = value; }} onResponderMove={move}
        onResponderRelease={(e) => set(Math.abs(e.nativeEvent.pageY - start.current.y) < 4 ? start.current.at + (e.nativeEvent.locationY - 100) / row : p.value)} onResponderTerminate={() => set(p.value)}
        style={{ height: 200 }}>
        <View pointerEvents="none" style={{ flex: 1 }}>
          {surface ? <Stage look={surface} style={{ flex: 1, borderRadius: 24 }}>{rows}</Stage> : (
            <View style={{ flex: 1, overflow: 'hidden', borderRadius: 16, backgroundColor: c.inset }}>
              <View style={{ position: 'absolute', left: 8, right: 8, top: 80, height: 40, borderRadius: 12, borderWidth: 2, borderColor: c.line, backgroundColor: c.surface }} />
              {rows}
            </View>
          )}
        </View>
      </View>
    </HoldTouch>
  );
}

/** `strike` fades and strikes a ticked label, for tasks; `fly` is the row's place when it flies in on mount. */
function Check({ checked, look, children, onPress, radio, hint, strike: struck = !radio, fly }: {
  checked: boolean; look: Scene; children: ReactNode; onPress: () => void; radio?: boolean; hint?: string; strike?: boolean; fly?: number;
}) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const [held, setHeld] = useState(false);
  const v = useSpring(checked ? 1 : 0, still, { stiffness: 380, damping: 20 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 });
  const strike = useSharedValue(checked ? 1 : 0);
  useEffect(() => { strike.value = still ? (checked ? 1 : 0) : withTiming(checked ? 1 : 0, { duration: 300 }); }, [checked]); // eslint-disable-line react-hooks/exhaustive-deps -- follows `checked`
  const line = useAnimatedStyle(() => ({ transform: [{ scaleX: strike.value }], opacity: strike.value > 0 ? 1 : 0 }));
  const flown = useSharedValue(fly === undefined || still ? 1 : 0);
  useEffect(() => { if (flown.value < 1) flown.value = withDelay(fly! * 70, withSpring(1, SPRING)); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on mount
  const enter = useAnimatedStyle(() => ({
    opacity: Math.min(1, flown.value * 1.5),
    transform: [{ translateX: (1 - flown.value) * -24 }, { translateY: (1 - flown.value) * 18 }, { rotate: `${(1 - flown.value) * -4}deg` }],
  }));
  return (
    <Animated.View style={enter}>
    <Pressable accessibilityRole={radio ? 'radio' : 'checkbox'} accessibilityState={{ checked }} accessibilityHint={hint}
      onPress={() => { tick(); onPress(); }} onPressIn={() => setHeld(true)} onPressOut={() => setHeld(false)}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8 }}>
      <SceneView scene={look} frame={{ v: v.v, press: press.v }} />
      <View style={{ flex: 1 }}>
        <View style={{ alignSelf: 'flex-start' }}>
          <Txt size={15} color={checked && struck ? 'muted' : 'ink'}>{children}</Txt>
          {struck ? <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: '50%', height: 2, borderRadius: 1, backgroundColor: c.muted, transformOrigin: 'left' }, line]} /> : null}
        </View>
        {hint ? <Txt size={13} color="ink2">{hint}</Txt> : null}
      </View>
    </Pressable>
    </Animated.View>
  );
}

/** A list to tick off. The box fills, its tick draws, the text fades and is struck through, and the count rolls on.
 *  With `settings` it is a group of switches instead: ticked means on, so there is no strike and no count, and the rows
 *  fly in. `look` draws the box; `surface` is its panel. */
export function Checklist({ title, items, done, onToggle, look = tickBox, surface, settings }: {
  title: string; items: { id: string; label: string }[]; done: string[]; onToggle: (id: string) => void; look?: Scene; surface?: StageLook; settings?: boolean;
}) {
  const count = items.filter((it) => done.includes(it.id)).length;
  return (
    <On look={surface} style={[{ alignSelf: 'stretch' }, surface && { borderRadius: 24, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 16 }]}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 12, paddingBottom: 4, paddingHorizontal: 8 }}>
        <Txt size={16} weight="bold" accessibilityRole="header">{title}</Txt>
        {settings ? null : (
          <View accessible accessibilityLabel={`${count} of ${items.length} done`} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <RollingNumber value={count} size={14} color="ink2" />
            <Txt size={14} weight="bold" color="ink2"> of {items.length} done</Txt>
          </View>
        )}
      </View>
      {items.map((it, i) => <Check key={it.id} checked={done.includes(it.id)} look={look} onPress={() => onToggle(it.id)} strike={!settings} fly={settings ? i : undefined}>{it.label}</Check>)}
    </On>
  );
}

/** One field and a round add button; the plus turns as the entry is sent. Return works too. `look` draws the field. */
export function AddField({ onAdd, label, placeholder, look }: { onAdd: (text: string) => void; label: string; placeholder?: string; look?: FieldLook }) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const f = useField(look);
  const [text, setText] = useState('');
  const spin = useSharedValue(0);
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 180}deg` }] }));
  const send = (typed = text) => {
    const t = typed.trim();
    if (!t) return;
    tick();
    onAdd(t);
    setText('');
    spin.value = 0;
    if (!still) spin.value = withTiming(1, { duration: 420 });
  };
  const off = !text.trim();
  return (
    <On look={look?.well} style={[{ alignSelf: 'stretch' }, f.ring]}>
      <TextInput {...f.props} value={text} onChangeText={setText} placeholder={placeholder} accessibilityLabel={label} returnKeyType="done" onSubmitEditing={(e) => send(e.nativeEvent.text)} maxLength={64}
        style={[f.style, { minHeight: 52, paddingLeft: 44, paddingRight: 56 }]} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 14, top: 16 }}><Icon name="edit" size={20} color="ink2" /></View>
      <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} disabled={off} onPress={() => send()}
        style={{ position: 'absolute', right: 6, top: 6, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: off ? f.c.track : f.c.ink }}>
        <Animated.View style={turn}><Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M12 5v14M5 12h14" stroke={off ? f.c.muted : f.c.surface} strokeWidth={2.6} strokeLinecap="round" /></Svg></Animated.View>
      </Pressable>
    </On>
  );
}

/** One choice of a few. A pill glides to the chosen row and its dot pops in. `look` draws the dot; `band` draws the pill
 *  as material. */
export function RadioChoices({ label, options, value, onChange, look = radioDot, band }: {
  label: string; options: { id: string; label: string; hint?: string }[]; value: string; onChange: (id: string) => void; look?: Scene; band?: StageLook;
}) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const tall = options.some((o) => o.hint) ? 60 : 44;
  const at = Math.max(0, options.findIndex((o) => o.id === value));
  const y = useSharedValue(at * tall);
  useEffect(() => { y.value = still ? at * tall : withSpring(at * tall, SPRING); }, [at, tall]); // eslint-disable-line react-hooks/exhaustive-deps -- follows the choice
  const pill = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ alignSelf: 'stretch' }}>
      <Txt size={16} weight="bold" style={{ paddingBottom: 4, paddingHorizontal: 8 }}>{label}</Txt>
      <View>
        <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: tall, borderRadius: band ? tall / 2 : 12, backgroundColor: band ? undefined : c.track, overflow: 'hidden' }, pill]}>
          {band ? <Stage look={band} style={{ flex: 1 }} /> : null}
        </Animated.View>
        {options.map((o) => (
          <View key={o.id} style={{ height: tall, justifyContent: 'center' }}>
            <Check radio checked={o.id === value} look={look} onPress={() => onChange(o.id)} hint={o.hint} fly={options.indexOf(o)}>{o.label}</Check>
          </View>
        ))}
      </View>
    </View>
  );
}

/** A keyboard and a display (`inputs.companion`, `typewriter`, `garden`, `melody`, `laser`): typed letters land on the
 *  display and the key goes down. Type with the phone's keyboard, or tap the drawn keys. Return calls `onSubmit`. */
export function TypingScene({ value, onChange, label, look = companion, placeholder, onSubmit }: {
  value: string; onChange: (s: string) => void; label: string; look?: KeyboardLook; placeholder?: string; onSubmit?: (s: string) => void;
}) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [focus, setFocus] = useState(false);
  const [keys, setKeys] = useState({ typed: 0, deleted: 0, sent: 0 });
  const k = useOnce(keys.typed, 380, still);
  const del = useOnce(keys.deleted, 320, still);
  const sent = useOnce(keys.sent, 1100, still);
  const lit = useSpring(focus ? 1 : 0, still);
  const [shift, setShift] = useState(false);
  // Fast taps can land before the last one is drawn, so typing goes by these and not by what is on screen.
  const latest = useRef(value);
  latest.current = value;
  const upper = useRef(false);
  const setUpper = (on: boolean) => { upper.current = on; setShift(on); };
  const type = (next: string) => {
    const grew = next.length > latest.current.length;
    latest.current = next;
    onChange(next);
    setKeys((s) => (grew ? { ...s, typed: s.typed + 1 } : { ...s, deleted: s.deleted + 1 }));
  };
  const enter = () => { if (!latest.current.trim()) return; onSubmit?.(latest.current); setKeys((s) => ({ ...s, sent: s.sent + 1 })); };
  const scale = width / look.w;
  const kbTop = look.top * scale - 8;
  const tap = (e: GestureResponderEvent) => {
    const key = keyAt(look, e.nativeEvent.locationX / scale, (e.nativeEvent.locationY + kbTop) / scale);
    if (!key) return;
    tick();
    if (key === '⏎') enter(); else if (key === '⌫') { if (latest.current) type(latest.current.slice(0, -1)); } else if (key === '⇧') setUpper(!upper.current); else { type(latest.current + (upper.current ? key.toUpperCase() : key)); setUpper(false); }
  };
  const [x, y, w, h] = look.screen;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%', maxWidth: 400, alignSelf: 'center' }}>
      {width > 0 && (
        <>
          <SceneView scene={look} width={width} frame={{ text: value, n: value.length, v: lit.v, vel: shift ? 1 : 0, press: keys.typed && k < 1 ? 1 - k : 0, over: keys.deleted && del < 1 ? del - 1 : 0, v2: keys.sent && sent < 1 ? sent : 0 }} />
          {/* The drawn keys: a tap types the key under the finger. VoiceOver uses the text field instead. */}
          <Pressable onPress={tap} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: 'absolute', left: 0, right: 0, top: kbTop, bottom: 0 }} />
          <TextInput value={value} accessibilityLabel={label} placeholder={placeholder} placeholderTextColor="transparent" autoCorrect={false} autoCapitalize="none" returnKeyType="done" caretHidden
            onChangeText={type} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} onSubmitEditing={enter} blurOnSubmit={false}
            style={{ position: 'absolute', left: x * scale, top: y * scale, width: w * scale, height: h * scale, color: 'transparent', borderRadius: 12, borderWidth: focus ? 2 : 0, borderColor: c.ink }} />
        </>
      )}
    </View>
  );
}

/** A text area with a count that rolls and warns near the limit; past it, the field says so in words. `look` draws the
 *  well and its panel. */
export function TextArea({ value, onChange, label, max, placeholder, look }: { value: string; onChange: (s: string) => void; label: string; max: number; placeholder?: string; look?: FieldLook }) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const f = useField(look);
  const n = [...value.replace(/\n/g, '')].length;
  const tone = countTone(n, max);
  const over = n > max;
  const shake = useSharedValue(0);
  useEffect(() => { if (over && !still) shake.value = withSequence(withTiming(-3, { duration: 60 }), withTiming(3, { duration: 80 }), withTiming(0, { duration: 60 })); }, [n]); // eslint-disable-line react-hooks/exhaustive-deps -- a nudge per key past the limit
  const nudge = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  return (
    <On look={look?.card} style={[{ gap: 8, alignSelf: 'stretch' }, look?.card && { borderRadius: 24, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 20 }]}>
      <Txt size={look?.card ? 16 : 14} weight={look?.card ? 'bold' : 'regular'} color={look?.card ? 'ink' : 'ink2'}>{label}</Txt>
      <On look={look?.well} style={f.ring}>
        <TextInput {...f.props} value={value} onChangeText={onChange} placeholder={placeholder} accessibilityLabel={label} accessibilityHint={`${n} of ${max} characters`} multiline
          style={[f.style, { minHeight: 112, paddingTop: 12, paddingBottom: 32, textAlignVertical: 'top' }, !look && over && { borderColor: c.weak }]} />
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: 12, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4 }, nudge]}>
          {over ? <><Icon name="error" size={16} color="weak" /><Txt size={13} weight="bold" color="weak">Too long ·</Txt></> : null}
          <RollingNumber value={n} size={13} color={tone === 'muted' ? 'ink2' : tone} />
          <Txt size={13} weight="bold" color={tone === 'muted' ? 'ink2' : tone}>{`/ ${max}`}</Txt>
        </Animated.View>
      </On>
    </On>
  );
}

const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', '⌫'];
function Key({ k, onPress }: { k: string; onPress: () => void }) {
  const still = useReducedMotion();
  const [held, setHeld] = useState(false);
  const p = useSpring(held ? 1 : 0, still, { stiffness: 900, damping: 30 });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={k === '⌫' ? 'Delete' : k === '.' ? 'Decimal point' : k} onPress={() => { tick(); onPress(); }}
      onPressIn={() => setHeld(true)} onPressOut={() => setHeld(false)} style={{ flex: 1, alignItems: 'center' }}>
      <SceneView scene={keycap} frame={{ text: k, n: k === '⌫' ? 1 : 0, press: p.v }} />
    </Pressable>
  );
}
/** A number pad of thick keycaps that sink into their wells with light under them; each digit lands on a liquid crystal
 *  display. For numeric answers. `surface` is the body it is set in. */
export function Keypad({ value, onChange, label, unit, surface }: { value: string; onChange: (s: string) => void; label: string; unit?: string; surface?: StageLook }) {
  const still = useReducedMotion();
  const pulse = useOnce(value || undefined, 260, still);
  // Fast presses can land before the last one is drawn.
  const latest = useRef(value);
  latest.current = value;
  const press = (key: string) => {
    const now = latest.current;
    if (key === '⌫') onChange(latest.current = now.slice(0, -1));
    else if (key === '.' ? !now.includes('.') : now.replace('.', '').length < 9) onChange(latest.current = now + key);
  };
  return (
    <On look={surface} style={[{ gap: 8, alignSelf: 'stretch' }, surface && { borderRadius: 24, padding: 16, paddingBottom: 20 }]}>
      <View accessible accessibilityLabel={`${label}: ${value || '0'}${unit ? ` ${unit}` : ''}`}>
        <SceneView scene={lcd} frame={{ text: value ? value + (unit ? ` ${unit}` : '') : '', press: value && pulse < 1 ? 1 - pulse : 0 }} />
      </View>
      {[0, 1, 2, 3].map((r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 8 }}>
          {KEYS.slice(r * 3, r * 3 + 3).map((k) => <Key key={k} k={k} onPress={() => press(k)} />)}
        </View>
      ))}
    </On>
  );
}
