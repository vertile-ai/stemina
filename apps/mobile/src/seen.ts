// Skins whose full-screen reveal this device has shown. The server keeps no such flag, so it lives on the device:
// a skin is revealed once, and equipping it again later happens in place.
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const key = (skin: string) => `stemina.revealed.${skin}`;
const WEB = Platform.OS === 'web';

export const revealSeen = async (skin: string) => !!(WEB ? localStorage.getItem(key(skin)) : await SecureStore.getItemAsync(key(skin)));
export const markRevealSeen = (skin: string) => (WEB ? localStorage.setItem(key(skin), '1') : SecureStore.setItemAsync(key(skin), '1'));
