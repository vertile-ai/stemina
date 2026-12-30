// Notices on the phone, the same set as the web's (../../web/motion/Notice.tsx) with the same positions and pictures
// (../../motion/notices.ts): a toast stack, an island, a receipt from the edge, filed notices, a bottom sheet and a confirm
// dialog. Without hover, "Show all" fans the stack and a finger on a notice pauses its count. Dialogs are a Modal, so the
// back button closes them and screen readers stay inside.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Modal, PanResponder, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { NOTICE_MS, RECEIPT_MS, SWIPE_PX, badge, ice, island, islandKey, mark, orbit, paper, receipt, stackHeight, stackPose, stamp, surface, thumb, useCountdown, useLeaving } from '../../motion/notices';
import { easeBack, lerp, type Shape } from '../../motion/scene';
import { useOnce, useSpring } from '../../motion/hooks';
import { Button, tap } from '../Button';
import { Icon } from '../Icon';
import { ThemeContext, themeOf, useTheme } from '../theme';
import { Txt } from '../Txt';
import { SceneView } from './Scene';

const say = (text: string) => AccessibilityInfo.announceForAccessibility(text);
// The notices' bodies are scenes shared with the web (paper, island, receipt, ice in ../../motion/notices.ts). Each is an
// object with fixed colours, so the text and buttons on it take the light or dark look that reads there.
const LIGHT = themeOf('light');
const DARKLOOK = themeOf('dark');

/** A body drawn behind its parent's content, at the parent's measured size `w` by `h`. */
function Body({ w, h, draw }: { w: number; h: number; draw: (w: number, h: number) => Shape[] }) {
  return w > 0 ? <SceneView scene={surface(w, h, draw)} width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} /> : null;
}

function Close({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="close" size={22} color="ink" />
    </Pressable>
  );
}

export interface NoticeItem {
  id: string; title: string; body?: string; icon?: ReactNode;
  /** Draws the notice's glossy badge, coloured by kind, when there is no `icon`. */
  kind?: 'saved' | 'comment' | 'warning';
}

const CARD = 68;
/** One card of a stack, on its paper. It drops in from above with a small overshoot, sinks a layer (down, smaller,
 *  darker) as newer cards arrive, and with `leaving` slides on the way it was thrown, or to the right. */
function StackCard({ item, i, open, leaving, onDismiss, onPick, onHold }: {
  item: NoticeItem; i: number; open: number; leaving?: boolean; onDismiss?: (id: string) => void; onPick?: (id: string) => void; onHold: (held: boolean) => void;
}) {
  const still = useReducedMotion();
  const [dx, setDx] = useState(0);
  const [w, setW] = useState(0);
  const [born, setBorn] = useState(false);
  useEffect(() => setBorn(true), []);
  const enter = useSpring(born ? 1 : 0, still, { stiffness: 160, damping: 12 }).v;
  const out = useSpring(leaving ? 1 : 0, still, { stiffness: 220, damping: 26 }).v;
  const way = dx < 0 ? -1 : 1;
  // Put back by the caller (an undo) while it was leaving: it returns to its place.
  useEffect(() => { if (!leaving) setDx(0); }, [leaving]);
  const layer = useSpring(i, still, { stiffness: 240, damping: 21 }).v;
  const pose = stackPose(layer, open, CARD);
  // The responder is made once; it reads the latest callbacks through this ref.
  const cb = useRef({ onDismiss, onHold });
  cb.current = { onDismiss, onHold };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !!cb.current.onDismiss && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderGrant: () => cb.current.onHold(true),
    onPanResponderMove: (_, g) => setDx(g.dx),
    onPanResponderRelease: (_, g) => { cb.current.onHold(false); if (Math.abs(g.dx) > SWIPE_PX) cb.current.onDismiss?.(item.id); else setDx(0); },
    onPanResponderTerminate: () => { cb.current.onHold(false); setDx(0); },
  })).current;
  const behind = leaving || (i > 0 && open < 0.5);
  // Paper stays solid in the hand, or two notices' words read through each other; it only fades on its way out.
  const fade = Math.min(1, enter * 2, Math.max(0, 2 - out * 2));
  return (
    <ThemeContext.Provider value={LIGHT}>
    <View {...(leaving ? {} : pan.panHandlers)} onLayout={(e) => setW(e.nativeEvent.layout.width)} importantForAccessibility={behind ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={behind} pointerEvents={behind ? 'none' : 'auto'}
      style={{
        position: 'absolute', left: 0, right: 0, top: 0, height: CARD, zIndex: leaving ? 11 : 10 - i,
        flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12, opacity: pose.o * fade,
        transform: [{ translateX: dx + way * out * (w + 40) }, { translateY: pose.y - (1 - enter) * 90 - (CARD * (1 - pose.s)) / 2 }, { rotate: `${way * out * 6}deg` }, { scale: pose.s }],
      }}>
      <Body w={w} h={CARD} draw={(w, h) => paper(w, h, pose.dim)} />
      <View style={{ width: 40, alignItems: 'center' }}>{item.icon ?? <SceneView scene={badge} frame={{ v: enter, text: item.kind ?? 'saved' }} width={40} height={40} />}</View>
      <Pressable accessibilityRole="button" onPress={() => onPick?.(item.id)} onPressIn={() => onHold(true)} onPressOut={() => onHold(false)} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
        <Txt size={15} weight="bold" numberOfLines={1}>{item.title}</Txt>
        {item.body ? <Txt size={13} color="ink2" numberOfLines={1}>{item.body}</Txt> : null}
      </Pressable>
      {onDismiss ? <Close label={`Dismiss ${item.title}`} onPress={() => onDismiss(item.id)} /> : null}
    </View>
    </ThemeContext.Provider>
  );
}

/** Newest notice in front, older ones peeking out below it. "Show all" fans them into a list; swipe one sideways to
 *  throw it away. With `ms` the oldest leaves after that long, paused while the stack is open or held. */
export function NoticeStack({ items, onDismiss, onPick, ms, style }: {
  items: NoticeItem[]; onDismiss?: (id: string) => void; onPick?: (id: string) => void; ms?: number; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const [pinned, setPinned] = useState(false);
  const [held, setHeld] = useState(false);
  const open = useSpring(pinned ? 1 : 0, still, { stiffness: 260, damping: 22 }).v;
  const gone = useLeaving(items, still ? 0 : 600);
  const oldest = items[items.length - 1];
  useCountdown(ms ? oldest?.id : null, ms ?? NOTICE_MS, pinned || held, () => oldest && onDismiss?.(oldest.id));
  const newest = items[0];
  useEffect(() => { if (newest) say(newest.title); }, [newest?.id]);
  const h = stackHeight(useSpring(items.length, still, { stiffness: 240, damping: 31 }).v, open, CARD);
  return (
    <View style={[{ alignSelf: 'stretch', gap: 8 }, style]}>
      <View style={{ height: h }}>
        {[...items.map((item, at) => ({ item, at, leaving: false })), ...gone.map((g) => ({ ...g, leaving: true }))].map(({ item, at, leaving }) => (
          <StackCard key={item.id} item={item} i={at} open={open} leaving={leaving} onDismiss={onDismiss} onPick={onPick} onHold={setHeld} />
        ))}
      </View>
      {items.length > 1 ? (
        <Button variant="quiet" size="sm" title={pinned ? 'Show less' : `Show all ${items.length}`} onPress={() => setPinned(!pinned)} style={{ alignSelf: 'flex-end' }} />
      ) : null}
    </View>
  );
}

/** A pill that grows into a card in place, its text arriving once the shape has grown. `files` show as small thumbnails.
 *  Tap the pill again or its Close pill to shrink it. */
export function Island({ title, badge: tag, files, open, onOpenChange, children, style }: {
  title: string; badge?: ReactNode; files?: string[]; open: boolean; onOpenChange: (open: boolean) => void; children?: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const k = useSpring(open ? 1 : 0, still, { stiffness: 230, damping: 21 }).v;
  const [full, setFull] = useState(320);
  const [tall, setTall] = useState(120);
  const w = Math.min(full, 360);
  const bw = lerp(Math.min(w, 220), w, k);
  const bh = lerp(48, 48 + tall, k);
  return (
    <View onLayout={(e) => setFull(e.nativeEvent.layout.width)} style={[{ alignSelf: 'stretch', alignItems: 'center' }, style]}>
      <ThemeContext.Provider value={DARKLOOK}>
      <View style={{ width: bw, height: bh }}>
        <Body w={bw} h={bh} draw={island} />
        <View style={{ flex: 1, borderRadius: 24, overflow: 'hidden' }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => { tap(); onOpenChange(!open); }}
            style={{ height: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#50dc96' }} />
            <Txt size={15} weight="bold" numberOfLines={1} style={{ flex: 1 }}>{title}</Txt>
            {tag}
          </Pressable>
          <View onLayout={(e) => setTall(e.nativeEvent.layout.height)} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={!open}
            pointerEvents={open ? 'auto' : 'none'} style={{ position: 'absolute', top: 48, width: w, gap: 12, paddingTop: 4, paddingHorizontal: 16, paddingBottom: 16, opacity: Math.max(0, (k - 0.55) / 0.45), transform: [{ translateY: (1 - k) * 8 }] }}>
            {files?.map((name) => (
              <View key={name} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <SceneView scene={thumb} frame={{ text: name }} width={32} height={40} />
                <Txt size={14} numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Txt>
              </View>
            ))}
            {children}
            <Pressable accessibilityRole="button" onPress={() => { tap(); onOpenChange(false); }}
              style={{ alignSelf: 'flex-end', width: 96, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Body w={96} h={44} draw={islandKey} />
              <Txt size={14} weight="bold" style={{ color: '#082c1a' }}>Close</Txt>
            </Pressable>
          </View>
        </View>
      </View>
      </ThemeContext.Provider>
    </View>
  );
}

/** A receipt that slides out from the right edge of its parent and is stamped. It leaves after six seconds; a finger on it
 *  pauses the count. Pass a new `notice.id`, from 1 up, for each event (a save, then its undo). */
export function Receipt({ notice, onUndo, onClose, style }: {
  notice: { id: number; title: string; body?: string } | null; onUndo?: () => void; onClose: () => void; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const [held, setHeld] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const k = useSpring(notice ? 1 : 0, still, { stiffness: 260, damping: 24 }).v;
  const inked = useOnce(notice?.id, 650, still);
  // Each new receipt feeds in again, tilted, and settles flat; closing slides it back out.
  const feed = useOnce(notice?.id, 520, still);
  const last = useRef(notice);
  if (notice) last.current = notice;
  const shown = last.current;
  useCountdown(notice?.id, RECEIPT_MS, held, onClose);
  useEffect(() => { if (notice) say(notice.title); }, [notice?.id]);
  const slide = notice ? Math.min(1, k) * easeBack(feed) : k;
  if (!shown || k < 0.01) return null;
  return (
    <ThemeContext.Provider value={LIGHT}>
    <View accessibilityRole="summary" accessibilityLiveRegion="polite" onTouchStart={() => setHeld(true)} onTouchEnd={() => setHeld(false)} onTouchCancel={() => setHeld(false)}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[{ position: 'absolute', right: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingLeft: 32, paddingRight: 16,
        opacity: Math.min(1, slide * 3), transform: [{ translateX: (1 - slide) * (size.w + 20) }, { rotate: `${(1 - slide) * -8}deg` }] }, style]}>
      <Body w={size.w} h={size.h} draw={receipt} />
      <SceneView scene={stamp} frame={{ v: inked }} width={44} height={44} />
      <View style={{ flexShrink: 1 }}>
        <Txt size={15} weight="bold">{shown.title}</Txt>
        {shown.body ? <Txt size={13} color="ink2">{shown.body}</Txt> : null}
      </View>
      {onUndo ? <Button variant="secondary" size="sm" title="Undo" onPress={onUndo} /> : null}
    </View>
    </ThemeContext.Provider>
  );
}

/** Notices fly from a source along their own arcs onto a timeline and stay there. Change `run` to file them again. */
export function Filed({ titles, run, style }: { titles: string[]; run: unknown; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const v = useOnce(run, 1500, still);
  return (
    <View accessible accessibilityRole="summary" accessibilityLabel={`${titles.length} notices filed: ${titles.join(', ')}`} style={[{ alignSelf: 'stretch' }, style]}>
      <SceneView scene={orbit} frame={{ v, text: titles.join('|') }} />
    </View>
  );
}

/** A Modal that springs in and out: `k` 0 to 1. It stays mounted until its exit has played. */
function useModal(open: boolean, spring = { stiffness: 300, damping: 24 }) {
  const still = useReducedMotion();
  const k = useSpring(open ? 1 : 0, still, spring).v;
  return { k, visible: open || k > 0.02 };
}

/** A bottom sheet. The page (`children`) steps back behind it, smaller and rounded, as on iOS. Drag it down, tap outside or
 *  press back to close. */
export function SheetStage({ open, onClose, title, sheet, children, style }: {
  open: boolean; onClose: () => void; title: string; sheet: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const { k, visible } = useModal(open, { stiffness: 260, damping: 26 });
  const still = useReducedMotion();
  const [pull, setPull] = useState({ y: 0, held: false });
  const dy = useSpring(pull.y, still || pull.held || !visible).v;
  useEffect(() => { if (open) setPull({ y: 0, held: false }); }, [open]);
  const [tall, setTall] = useState(400);
  const latest = useRef(onClose);
  latest.current = onClose;
  const pan = useRef(PanResponder.create({
    // Held from the first touch: in a modal a move alone does not reach a view that let the touch go by.
    onStartShouldSetPanResponder: () => true,
    // A pull down that starts on a button in the sheet is still a pull: take it from the button.
    onMoveShouldSetPanResponderCapture: (_, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => setPull({ y: Math.max(0, g.dy), held: true }),
    // Let go far down, it leaves from there; otherwise it springs back up.
    onPanResponderRelease: (_, g) => { const away = g.dy > 90; setPull({ y: away ? g.dy : 0, held: false }); if (away) latest.current(); },
    onPanResponderTerminate: () => setPull({ y: 0, held: false }),
  })).current;
  return (
    <View style={[{ alignSelf: 'stretch', borderRadius: 16, overflow: 'hidden', backgroundColor: c.ink }, style]}>
      <View style={{ backgroundColor: c.bg, borderRadius: 16, opacity: 1 - 0.35 * k, transform: [{ scale: 1 - 0.06 * k }] }}>{children}</View>
      <Modal transparent visible={visible} onRequestClose={onClose} animationType="none" statusBarTranslucent>
        <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={{ flex: 1, backgroundColor: c.scrim, opacity: k }} />
        <View {...pan.panHandlers} accessibilityViewIsModal onLayout={(e) => setTall(e.nativeEvent.layout.height)}
          // It reaches 40 below the screen, so a bounce upwards never shows a gap.
          style={{ position: 'absolute', left: 0, right: 0, bottom: -40, backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1,
            borderColor: c.line, paddingHorizontal: 16, paddingBottom: 72, transform: [{ translateY: (1 - k) * tall + dy }] }}>
          <View style={{ height: 28, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 40, height: 6, borderRadius: 3, backgroundColor: c.lineStrong }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt size={20} weight="bold" accessibilityRole="header">{title}</Txt>
            <Close label="Close" onPress={onClose} />
          </View>
          {sheet}
        </View>
      </Modal>
    </View>
  );
}

/** Asks before a change. Confirming turns the badge's "!" into a tick and the title into `doneTitle`; the confirm button
 *  then reads Done and closes. Back cancels. */
export function ConfirmDialog({ open, title, body, confirmLabel, doneTitle, onConfirm, onClose }: {
  open: boolean; title: string; body?: string; confirmLabel: string; doneTitle: string; onConfirm: () => void; onClose: () => void;
}) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const { k, visible } = useModal(open);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [done, setDone] = useState(false);
  useEffect(() => { if (open) setDone(false); }, [open]);
  const flip = useOnce(done || null, 420, still);
  return (
    <Modal transparent visible={visible} onRequestClose={onClose} animationType="none" statusBarTranslucent>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: c.scrim, opacity: Math.min(1, k * 2) }}>
        <ThemeContext.Provider value={LIGHT}>
        <View accessibilityViewIsModal onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
          style={{ width: '100%', maxWidth: 380, alignItems: 'center', gap: 12, padding: 24, transform: [{ scale: 0.86 + 0.14 * k }] }}>
          <Body w={size.w} h={size.h} draw={ice} />
          <SceneView scene={mark} frame={{ v: done ? flip : 0 }} width={56} height={56} />
          <Txt size={20} weight="bold" accessibilityRole="header" accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>{done ? doneTitle : title}</Txt>
          {/* The question's body speaks of the change to come, so it goes once the change is done. */}
          {body && !done ? <Txt size={14} color="ink2" style={{ textAlign: 'center' }}>{body}</Txt> : null}
          <View style={{ flexDirection: 'row', gap: 12, alignSelf: 'stretch', marginTop: 8 }}>
            {done ? null : <Button variant="secondary" size="md" title="Cancel" onPress={onClose} style={{ flex: 1 }} />}
            <Pressable accessibilityRole="button" onPress={() => { tap(); if (done) onClose(); else { setDone(true); onConfirm(); } }}
              style={({ pressed }) => ({ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? '#24a050' : '#1e5c7a',
                borderBottomWidth: pressed ? 1 : 3, borderColor: done ? '#0e5024' : '#0c2c3c', transform: [{ translateY: pressed ? 2 : 0 }] })}>
              <Txt size={16} weight="bold" style={{ color: '#ffffff' }}>{done ? 'Done' : confirmLabel}</Txt>
            </Pressable>
          </View>
        </View>
        </ThemeContext.Provider>
      </View>
    </Modal>
  );
}
