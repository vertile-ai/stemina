export const ACTIONS: Record<string, string>;
export type AuditActor = { id: string; role?: string } | null;
export interface RequestInfo { ip: string | null; userAgent: string | null; requestId: string; sessionRef: string | null; actor: AuditActor; extra?: Record<string, any>; body?: any; [key: string]: unknown }
export interface AuditEvent {
  app: 'play' | 'classes'; action: string; actorId?: string | null; actorRole?: string | null; subjectId?: string | null;
  targetType?: string | null; targetId?: string | null; outcome: 'ok' | 'denied' | 'error'; status?: number | null;
  sessionRef?: string | null; ip?: string | null; userAgent?: string | null; requestId?: string | null; route?: string | null;
  meta: Record<string, unknown>;
}
/** What an extractor in a spec can read. `body`, `params`, `query` and `result` depend on the adapter. */
export interface AuditCtx<R = any> {
  args: unknown[]; request: RequestInfo; actor: AuditActor; result: R; error?: unknown; status?: number;
  body?: any; params?: Record<string, string>; query?: Record<string, string>;
  /** Set for a streamed response, once it has ended: how, and how long it ran. */
  stream?: StreamEnd;
}
export interface StreamEnd { reason: 'complete' | 'abort' | 'error'; durationMs: number; firstChunkMs: number | null; chunks: number; bytes: number }
export interface AuditSpec<R = any> {
  /** A name from ACTIONS, or a function choosing one from the call (null skips the audit). */
  action: string | ((ctx: AuditCtx<R>) => string | null | undefined);
  /** Who did it, when the request has not got a signed-in person yet (read before the function runs). */
  actor?: (ctx: Partial<AuditCtx<R>>) => AuditActor | Promise<AuditActor>;
  target?: (ctx: AuditCtx<R>) => { type?: string; id?: string | null; subject?: string | null } | undefined;
  /** The allow-list of what to store: name -> a path like "result.emailSent" or "body.count", or a function. */
  record?: Record<string, string | ((ctx: AuditCtx<R>) => unknown)>;
  /** Record only failures (`error`) or only successes (`ok`). Default: both. */
  on?: 'ok' | 'error';
  when?: (ctx: AuditCtx<R>) => boolean;
  outcome?: (ctx: AuditCtx<R>) => 'ok' | 'denied' | 'error' | undefined;
  /** Write at most one row per actor, action and target in this many ms (views). */
  throttleMs?: number;
  /** Parse a JSON response into `result` (needed by Hono handlers whose target/record read the result). */
  readResult?: boolean;
}
export interface AdapterOutput { status?: number; result: unknown; error?: unknown; /** Resolves when a streamed response ends; the row is written then. */ streamEnd?: Promise<StreamEnd> }
export interface Adapter {
  input(args: unknown[]): any;
  output(args: unknown[], result: unknown, error: unknown, spec: AuditSpec): Promise<AdapterOutput> | AdapterOutput;
}
export const functionAdapter: Adapter;
export function createAuditor(options: { app: 'play' | 'classes'; write: (event: AuditEvent) => Promise<unknown>; adapter?: Adapter }): {
  audited<F extends (...args: any[]) => any>(spec: AuditSpec, fn: F): F;
  record(event: Partial<AuditEvent> & { action: string }): Promise<void>;
};
export function cleanMeta(meta: Record<string, unknown>): Record<string, unknown>;
export function maskEmail(value: unknown): string;
export function hashRef(value: unknown): string;
export function outcomeOf(status: number | undefined): 'ok' | 'denied' | 'error';
export function clientIp(headers: unknown, names?: string[]): string | null;
export function requestInfo(headers: unknown, extra?: Record<string, unknown>): RequestInfo;
export function runWithRequest<T>(info: RequestInfo, fn: () => T): T;
export function currentRequest(): RequestInfo | undefined;
export function parkBody(body: unknown): void;
export function annotate(patch: Record<string, unknown>): void;
export function setActor(actor: AuditActor | undefined, sessionRef?: string | null): void;
export function writeAudit(write: (event: AuditEvent) => Promise<unknown>, event: AuditEvent): Promise<void>;
export function keepAlive(promise: Promise<unknown>): void;
export function flushAudit(): Promise<unknown>;
