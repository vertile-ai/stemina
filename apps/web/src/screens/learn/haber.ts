// The Haber equilibrium model behind the Lesson board's 3D studio: N2(g) + 3H2(g) ⇌ 2NH3(g), ΔH < 0.
// Kp(T) is fitted to the textbook values Kp = 1.64e-4 atm⁻² at 400 °C and 1.45e-5 atm⁻² at 500 °C (ideal gases),
// so 450 °C gives 4.5e-5 atm⁻². The yield is the percentage of the hydrogen (the limiting reactant) converted to
// ammonia at equilibrium, from a 1 : 3 feed plus any extra nitrogen. Pure functions, no UI.

export interface Conditions {
  /** Total pressure, atm. */
  p: number;
  /** Temperature, °C. */
  T: number;
  /** Extra N2 added, in units of half the stoichiometric N2 (each "Add N2" press). */
  n2: number;
}

const R = 0.082057; // L atm mol⁻¹ K⁻¹
const KP_723 = 4.51e-5; // atm⁻² at 450 °C
const DH_OVER_R = 12620; // K, from the 400 °C and 500 °C values

/** Kp in atm⁻² at T °C. */
export const kp = (T: number) => KP_723 * Math.exp(DH_OVER_R * (1 / (T + 273.15) - 1 / 723.15));

/** Kc in M⁻² at T °C: Kc = Kp (RT)^−Δn with Δn = −2. */
export const kc = (T: number) => kp(T) * (R * (T + 273.15)) ** 2;

/** Extent of reaction ξ (mol NH3 formed = 2ξ) from 1 + n2/2 mol N2 and 3 mol H2 at equilibrium. */
export function extent({ p, T, n2 }: Conditions) {
  const nN2 = 1 + n2 / 2;
  const K = kp(T);
  // Kp·P² = x(NH3)² / (x(N2)·x(H2)³), a monotonic function of ξ on (0, 1): bisect.
  const f = (xi: number) => {
    const tot = nN2 + 3 - 2 * xi;
    return (2 * xi) ** 2 * tot ** 2 - K * p * p * (nN2 - xi) * (3 - 3 * xi) ** 3;
  };
  let lo = 0;
  let hi = Math.min(1, nN2) - 1e-12;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

/** Equilibrium yield, % of the hydrogen converted to ammonia (rounded). */
export const yieldOf = (c: Conditions) => Math.round(extent(c) * 100);

/** Mole fraction of NH3 in the equilibrium mixture, %. */
export const ammoniaPercent = (c: Conditions) => {
  const xi = extent(c);
  return (100 * 2 * xi) / (1 + c.n2 / 2 + 3 - 2 * xi);
};

/** Kc as the board prints it: 2 significant figures below 1, one decimal below 100. */
export const formatK = (k: number) => (k >= 100 ? String(Math.round(k)) : k >= 1 ? k.toFixed(1) : k.toPrecision(2));

export type Shift = 'right' | 'left' | 'none';

/** Which way the mixture at `before` moves when conditions become `now`. */
export const shiftOf = (before: Conditions, now: Conditions): Shift => {
  const a = extent(before);
  const b = extent(now);
  return Math.abs(b - a) < 1e-6 ? 'none' : b > a ? 'right' : 'left';
};
