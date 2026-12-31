export function exportActivity(rows: import('./events-core.mjs').ClientEventRow[]): void;
export function startRequest(service: 'play' | 'classes', method: string, traceparent?: string): {
  requestId: string;
  finish(route: string, statusCode: number, error?: unknown, batch?: { jsErrors: number; writeFailed: boolean }): void;
};
