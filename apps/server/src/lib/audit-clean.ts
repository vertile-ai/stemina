// Values a refused request carried, made safe to put in an audit row. A refused call is exactly where the client may be
// sending anything, so a value is kept only if it has the shape the field should have; otherwise it is left out.

/** An integer within [min, max], else undefined. */
export const auditInt = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : undefined;

/** A finite number of milliseconds, rounded and clamped to [0, max]; else undefined. */
export const auditMs = (v: unknown, max = 600_000): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(0, Math.min(max, v))) : undefined;

/** An identifier (letters, digits, `. _ : -`, at most 80 characters), else undefined: no free text, spaces or markup. */
export const auditId = (v: unknown): string | undefined => (typeof v === 'string' && /^[\w.:-]{1,80}$/.test(v) ? v : undefined);

/** One of the known values, else undefined. */
export const auditEnum = <T extends string>(v: unknown, allowed: readonly T[]): T | undefined => (allowed.includes(v as T) ? (v as T) : undefined);
