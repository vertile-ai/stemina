// The native app's looks. Colours, fonts and the theme context live in @app/ui (packages/ui/src/tokens.ts and
// native/theme.ts) and are re-exported here, so screens import them from '../theme'.
import type { Me } from '@app/shared';
import type { Colors, Look } from '@app/ui/tokens';

export * from '@app/ui/tokens';
export { ThemeContext, font, themeOf, useTheme, type Theme } from '@app/ui/native';

/** The look of a signed-in learner, as the web resolves it: a released skin when equipped (christmas only while its flag
 *  is on), else the classic skin in the profile theme ('system' follows the device). Signed out is island. */
export function lookOf(me: Me | undefined, system: 'light' | 'dark' | null | undefined): Look {
  if (!me) return 'island';
  const { skin, theme } = me.profile;
  if (skin === 'island') return 'island';
  if (skin === 'christmas' && me.flags?.christmasSkin) return 'christmas';
  return theme === 'system' ? (system === 'light' ? 'light' : 'dark') : theme;
}

/** Subject hue, from the world art. */
export const areaColor = (c: Colors, area: 'maths' | 'physics' | 'chemistry' | 'biology') =>
  ({ maths: c.artMaths, physics: c.artPhysics, chemistry: c.artChemistry, biology: c.artBiology })[area];

/** Learn's topic banner for a subject: face and bottom edge. */
export const bannerColor = (c: Colors, area: 'maths' | 'physics' | 'chemistry' | 'biology') =>
  ({
    maths: [c.bannerMaths, c.bannerMathsEdge],
    physics: [c.bannerPhysics, c.bannerPhysicsEdge],
    chemistry: [c.bannerChemistry, c.bannerChemistryEdge],
    biology: [c.bannerBiology, c.bannerBiologyEdge],
  })[area];
