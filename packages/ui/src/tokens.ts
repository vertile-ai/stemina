// Stemina's design tokens, the single source for the web (theme.css and looks.css are generated from this file by
// `pnpm --filter @app/ui css`) and the native app. One colour set per look: island and christmas (the skins), dark and
// light (the classic skin). Names are camelCase here and kebab-case in CSS (lineStrong is --color-line-strong).

export const DARK = {
  bg: '#131418',
  inset: '#0e0f12',
  surface: '#1c1d22',
  selected: '#2b1d17',
  track: '#2a2b31',
  line: '#2f3038',
  /** Quiet bars (the week chart); lineStrong is the strong border. */
  line2: '#3a3b44',
  lineStrong: '#4a4c57',
  levelLetter: '#faf7ff',
  brand: '#ff7a45',
  brandShadow: '#c2521f',
  onBrand: '#2a0d02',
  brandInk: '#ff8a5b',
  brandInkHover: '#ffa27a',
  ink: '#f2f2f4',
  ink2: '#c9cad2',
  muted: '#a0a2ad',
  weak: '#ff5c7a',
  weakBg: '#ff5c7a',
  weakShadow: '#c23350',
  /** The answer panel after a wrong answer (right: successBg). */
  weakPanel: '#3a1a22',
  streak: '#ffc23d',
  warn: '#ffc23d',
  success: '#4fd68a',
  successBg: '#163325',
  successShadow: '#2c9a5c',
  atomN: '#45d6ff',
  atomN2: '#3b6fe0',
  atomH: '#ffffff',
  atomH2: '#b9bac4',
  /** Lesson heat tints. */
  tintHot: 'rgba(255,92,122,0.1)',
  tintCold: 'rgba(110,139,255,0.1)',
  glowWarm: 'rgba(255,122,69,0.22)',
  glowCool: 'rgba(124,92,255,0.18)',
  /** The web's shadow-float colour. */
  floatShadow: 'rgba(0,0,0,0.55)',
  artMaths: '#6ea8ff',
  artPhysics: '#c6a6ff',
  artChemistry: '#3fd6c6',
  artBiology: '#7bdc5a',
  /** Learn's topic banners, one per subject, the same in every look: face and its darker bottom edge. White text on each
   *  face is at least 4.5:1. */
  bannerMaths: '#2f6fe0',
  bannerMathsEdge: '#1f4fa8',
  bannerPhysics: '#7a4fe0',
  bannerPhysicsEdge: '#5631b0',
  bannerChemistry: '#0e7a6f',
  bannerChemistryEdge: '#085449',
  bannerBiology: '#367a1c',
  bannerBiologyEdge: '#24560f',
  onBanner: '#ffffff',
  /** Sheet and modal scrim. */
  scrim: 'rgba(0,0,0,0.5)',
  /** The level chip: fill and text. */
  actBottom: '#ff7a45',
  onAct: '#2a0d02',
  /** Big titles over a scene: fill and outline (transparent = no outline). */
  titleInk: '#f2f2f4',
  outline: 'transparent',
  /** Scene sky behind the art while it loads. */
  sky: '#131418',
  /** Learn path: track and its accent. */
  path: '#2a2b31',
  pathAccent: '#ff7a45',
  /** Path node faces: neutral (not started). */
  nodeTop: '#3a3b45',
  nodeEdge: '#0b0b0e',
};

export type Colors = typeof DARK;

export const LIGHT: Colors = {
  ...DARK,
  bg: '#f6f6f4',
  inset: '#ecece8',
  surface: '#ffffff',
  selected: '#fdebe1',
  track: '#e6e6e1',
  line: '#deded9',
  line2: '#cfcfc9',
  lineStrong: '#a9a9a2',
  brandInk: '#c2410c',
  brandInkHover: '#9a3412',
  ink: '#17181c',
  ink2: '#3f4048',
  muted: '#63646e',
  weak: '#c21d43',
  weakBg: '#d6264f',
  weakShadow: '#9b1736',
  weakPanel: '#fde4e9',
  streak: '#a34700',
  warn: '#8f5b00',
  success: '#0f7a45',
  successBg: '#dcf5e6',
  successShadow: '#07522d',
  glowWarm: 'rgba(255,122,69,0.28)',
  glowCool: 'rgba(124,92,255,0.16)',
  floatShadow: 'rgba(23,24,28,0.18)',
  artMaths: '#2f6fe0',
  artPhysics: '#7a4fe0',
  artChemistry: '#0f9c8e',
  artBiology: '#3f9a22',
  scrim: 'rgba(23,24,28,0.35)',
  titleInk: '#17181c',
  sky: '#f6f6f4',
  path: '#deded9',
  nodeTop: '#ffffff',
  nodeEdge: '#9db6c9',
};

export const ISLAND: Colors = {
  ...LIGHT,
  bg: '#e5f5ff',
  inset: '#eaf6ff',
  surface: '#ffffff',
  selected: '#d7f2ff',
  track: '#d7eafb',
  line: '#b2d3ef',
  line2: '#91bbdf',
  lineStrong: '#5a91c7',
  brand: '#ffbc27',
  brandShadow: '#d37710',
  onBrand: '#232d50',
  brandInk: '#075ac2',
  brandInkHover: '#003d91',
  floatShadow: '#0a408763',
  ink: '#102b59',
  ink2: '#284971',
  muted: '#486482',
  weak: '#be2248',
  weakBg: '#d8345a',
  streak: '#a34700',
  success: '#057a54',
  successBg: '#d5f5e6',
  actBottom: '#1355cc',
  onAct: '#ffffff',
  titleInk: '#ffffff',
  outline: '#123567',
  sky: '#3f9bd8',
  path: '#1c4982',
  pathAccent: '#ff9d2e',
};

export const CHRISTMAS: Colors = {
  ...LIGHT,
  bg: '#fff8e9',
  inset: '#fff0d7',
  surface: '#fffef9',
  selected: '#d2f6e9',
  track: '#eee6d2',
  line: '#ded8c4',
  line2: '#c5cabe',
  lineStrong: '#709b92',
  brand: '#ce223b',
  brandShadow: '#91132b',
  onBrand: '#fffdf5',
  brandInk: '#af1530',
  brandInkHover: '#850921',
  floatShadow: '#003d3833',
  ink: '#073d3b',
  ink2: '#224f49',
  muted: '#526863',
  weak: '#af1530',
  weakBg: '#d8345a',
  streak: '#a34700',
  success: '#087359',
  successBg: '#d2f6e9',
  actBottom: '#007063',
  onAct: '#ffffff',
  titleInk: '#fffef3',
  outline: '#00564f',
  sky: '#17b0f5',
  path: '#c98a3c',
  pathAccent: '#ce223b',
};

export type Look = 'island' | 'christmas' | 'dark' | 'light';
export const LOOKS: Record<Look, Colors> = { island: ISLAND, christmas: CHRISTMAS, dark: DARK, light: LIGHT };

/** Component sizes in px, the same on the web and the phone. */
export const size = {
  /** Height, corner radius, primary edge depth, font size and horizontal padding. */
  button: {
    lg: { height: 52, radius: 16, edge: 4, font: 17, padding: 20 },
    md: { height: 44, radius: 13, edge: 3, font: 15, padding: 14 },
    sm: { height: 36, radius: 13, edge: 3, font: 15, padding: 14 },
    /** How far a secondary button's face sits above its bottom, under its border. */
    secondaryEdge: 2,
  },
  /** Corner radius, border width and the thicker bottom of a card that is tappable as a whole. */
  card: { radius: 20, border: 2, tappableBottom: 4 },
  progress: { height: 9, thick: 12, radius: 9 },
} as const;
