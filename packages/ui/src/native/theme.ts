// The native app's theme: the look's colours (tokens.ts) and fonts, given to every component through ThemeContext.
import { createContext, useContext } from 'react';
import { LOOKS, type Colors, type Look } from '../tokens';

/** Font family names as loaded in apps/mobile/src/app/_layout.tsx. */
export const font = {
  /** Display face of the classic looks; Theme.display is the one to use. */
  display: 'Unbounded_800ExtraBold',
  lilita: 'LilitaOne',
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
  bold: 'Geist_700Bold',
  icon: 'MaterialSymbolsRounded',
} as const;

export type Theme = {
  c: Colors;
  dark: boolean;
  look: Look;
  /** Display font family: Lilita One on island and christmas, Unbounded on dark and light. */
  display: string;
  /** Unbounded is much wider than Lilita One: display sizes are written for Lilita and scaled by this. */
  displayScale: number;
};

export function themeOf(look: Look): Theme {
  const classic = look === 'dark' || look === 'light';
  return { c: LOOKS[look], dark: look === 'dark', look, display: classic ? font.display : font.lilita, displayScale: classic ? 0.7 : 1 };
}

export const ThemeContext = createContext<Theme>(themeOf('island'));
export const useTheme = () => useContext(ThemeContext);
