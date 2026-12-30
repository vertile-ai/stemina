// Full-screen study chrome shared by the question set and the lesson, in the redesign (gen.py lesson() and practice()):
// the practice scene with its veil, a top bar (raised close button, the progress pill, an optional pill on the right)
// and a bar docked to the bottom that rides above the keyboard.
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useEffect, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, type Colors } from '../theme';
import { IconButton, Scene } from '../ui';

/** Back where the learner came from; the Home tab when the screen was opened directly. */
export const leave = (fallback = '/') => (router.canGoBack() ? router.back() : router.replace(fallback as never));

/** The practice place behind a lesson or set. On island and christmas the art fades into the page under the card
 *  (the veil in gen.py), so long text never sits on the busy part of the painting. */
export function StudyScene() {
  const { c, look } = useTheme();
  const painted = look === 'island' || look === 'christmas';
  return (
    <>
      <Scene place="practice" />
      {painted && (
        <LinearGradient pointerEvents="none" colors={[`${c.bg}00`, `${c.bg}00`, `${c.bg}d9`]} locations={[0, 0.21, 0.5]}
          style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
      )}
    </>
  );
}

export function TopBar({ closeLabel, onClose, children, right }: { closeLabel: string; onClose: () => void; children: ReactNode; right?: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 14, paddingBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <IconButton icon="close" label={closeLabel} onPress={onClose} />
      <View style={{ flex: 1, padding: 6, borderRadius: 999, borderWidth: 2, borderColor: c.line, backgroundColor: c.surface }}>{children}</View>
      {right}
    </View>
  );
}

/** One segment per step. `tones` colours each one (a set: right, wrong); otherwise done steps are filled and the
 *  current one is half filled. */
export function Segments({ total, done, current, label, tones }: { total: number; done: number; current: number; label: string; tones?: (keyof Colors)[] }) {
  const { c } = useTheme();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: total, now: done }} style={{ flexDirection: 'row', gap: total > 6 ? 4 : 5 }}>
      {Array.from({ length: total }, (_, i) => {
        const tone = tones?.[i];
        return (
          <View key={i} style={{ flex: 1, height: 11, borderRadius: 9, backgroundColor: c.track, overflow: 'hidden' }}>
            <View style={{ width: tone || i < done ? '100%' : i === current ? '50%' : '0%', height: 11, borderRadius: 9, backgroundColor: tone ? c[tone] : c.brand }} />
          </View>
        );
      })}
    </View>
  );
}

/** The bottom bar under the scrolling content (in flow, so a KeyboardAvoidingView lifts it): flat, with the
 *  safe inset. */
export function Dock({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  // Above the keyboard the home-indicator inset is covered, so it would only leave a gap.
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardWillShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardWillHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return (
    <View
      style={{
        backgroundColor: c.surface,
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: keyboard ? 12 : Math.max(insets.bottom, 14),
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      {children}
    </View>
  );
}
