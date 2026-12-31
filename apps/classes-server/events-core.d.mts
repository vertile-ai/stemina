export type PropSpec = ['s', number] | ['n', number, number] | ['b'] | ['match', RegExp];
export const CLIENT_EVENTS: Record<string, Record<string, PropSpec>>;
export const LIMITS: { events: number; bytes: number; retentionDays: number };
/** `header(name)` reads a request header (lower-case name). */
export function optedOut(header: (name: string) => string | null | undefined | string[]): boolean;
export function cleanPath(value: unknown): string | null;
export interface ClientEvent { name: string; clientTs: number | null; path: string | null; seq: number | null; props: Record<string, unknown> }
export function validateBatch(raw: unknown, now?: number): { error: string } | { visitId: string; events: ClientEvent[]; rejected: number; error?: undefined };
export class Limiter { constructor(now?: () => number); take(key: string, max: number, windowMs: number, cost?: number): number }
export interface ClientEventRow {
  app: 'play' | 'classes'; name: string; actorId: string | null; actorRole: string | null; visitId: string; sessionRef: string | null;
  path: string | null; seq: number | null; clientTs: Date | null; ip: string | null; userAgent: string | null; props: Record<string, unknown>;
}
export function toRows(app: 'play' | 'classes', batch: { visitId: string; events: ClientEvent[] }, who: { id: string; role?: string | null; sessionRef?: string | null } | null, request: { ip?: string | null; userAgent?: string | null }): ClientEventRow[];
export function forgetVisits(): void;
export function markPlaced(rows: ClientEventRow[]): void;
export function storeBatch(rows: ClientEventRow[], write: (rows: ClientEventRow[]) => Promise<unknown>): Promise<void>;
