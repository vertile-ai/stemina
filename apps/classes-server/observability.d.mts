export function captureError(error: unknown, details: { code: string; operation: string }): void;
export function exportActivity(rows: import('./events-core.mjs').ClientEventRow[]): void;
export function startRequest(service: 'play' | 'classes', method: string, traceparent?: string): {
  requestId: string;
  finish(route: string, statusCode: number, error?: unknown, extra?: import('./audit-core.mjs').RequestInfo['extra']): void;
};
