export class BusinessLogger {
  constructor(prefix: string);
  readonly prefix: string;
  error(error: unknown, details: { code: string; operation: string; message: string }): void;
}
export const log: Record<'play' | 'student' | 'teacher' | 'parent' | 'shared', BusinessLogger>;
export function exportActivity(rows: import('./events-core.mjs').ClientEventRow[]): void;
export function startRequest(service: 'play' | 'classes', method: string, traceparent?: string): {
  requestId: string;
  finish(route: string, statusCode: number, error?: unknown, extra?: import('./audit-core.mjs').RequestInfo['extra'], role?: string): void;
};
