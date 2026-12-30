// Every haptic in the native app goes through here, so the learner's Vibration setting (on by default) silences them all.
import * as Haptics from 'expo-haptics';

let on = true;
export const setHaptics = (value: boolean) => { on = value; };
export const hapticsOn = () => on;

type Kind = 'light' | 'medium' | 'select' | 'success' | 'warning' | 'error';

export function haptic(kind: Kind) {
  if (!on) return;
  const done =
    kind === 'light' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    : kind === 'medium' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    : kind === 'select' ? Haptics.selectionAsync()
    : Haptics.notificationAsync(kind === 'success' ? Haptics.NotificationFeedbackType.Success : kind === 'warning' ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Error);
  void done.catch(() => {});
}
