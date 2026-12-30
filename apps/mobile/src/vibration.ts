// The Vibration setting: on by default, kept on this device only (as seen.ts), and applied to every haptic through
// @app/ui/native's haptic().
import { setHaptics } from '@app/ui/native';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'stemina.vibration';
const WEB = Platform.OS === 'web';

/** Read once at app start. */
export async function loadVibration() {
  const value = WEB ? localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
  setHaptics(value !== 'off');
}

export function saveVibration(on: boolean) {
  setHaptics(on);
  return WEB ? localStorage.setItem(KEY, on ? 'on' : 'off') : SecureStore.setItemAsync(KEY, on ? 'on' : 'off');
}
