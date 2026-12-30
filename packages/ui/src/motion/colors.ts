// Colours every look shares, for scenes that mix them.
import { DARK } from '../tokens';
import { mix } from './scene';

/** Cold to hot. White text is readable on all of it. */
export const HEAT = [DARK.bannerMaths, DARK.bannerPhysics, '#d8345a'];
export const heat = (v: number) => (v < 0.5 ? mix(HEAT[0], HEAT[1], v * 2) : mix(HEAT[1], HEAT[2], v * 2 - 1));
