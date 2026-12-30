// Levelling up, wherever the XP came from (a set, a lesson, a match, a quest): when the learner's refetched level is higher
// than the last one seen, atoms fly together into a molecule with the new level. It sits over the screen for three seconds,
// takes no touches and is announced once. As apps/web/src/app/LevelUp.tsx.
import type { Me } from '@app/shared';
import { Celebration } from '@app/ui/native/motion';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import Animated, { FadeOut, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Title } from '@app/ui/native';
import { useTheme } from '../theme';
import { celebrate } from './Celebrate';

export function LevelUp({ me }: { me: Me | undefined }) {
  const { c } = useTheme();
  const inset = useSafeAreaInsets();
  const still = useReducedMotion();
  const seen = useRef<{ id: string; level: number } | null>(null);
  const [level, setLevel] = useState<number | null>(null);
  const id = me?.user.id;
  const now = me?.profile.level.level;
  useEffect(() => {
    if (!id || now === undefined) return;
    const last = seen.current;
    seen.current = { id, level: now };
    if (!last || last.id !== id || now <= last.level) return;
    setLevel(now);
    celebrate();
    AccessibilityInfo.announceForAccessibility(`Level up, level ${now}`);
  }, [id, now]);
  useEffect(() => {
    if (level === null) return;
    const timer = setTimeout(() => setLevel(null), 3200);
    return () => clearTimeout(timer);
  }, [level]);
  if (level === null) return null;
  return (
    <Animated.View entering={still ? undefined : ZoomIn.duration(200)} exiting={still ? undefined : FadeOut.duration(200)} pointerEvents="none"
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: 32, right: 32, top: inset.top + 64, padding: 16, borderRadius: 20, borderWidth: 2, borderBottomWidth: 5, borderColor: c.line, backgroundColor: c.surface }}>
      <Celebration play={level} n={level} text={String(level)} />
      <Title size={24} align="center" header={false}>Level up</Title>
    </Animated.View>
  );
}
