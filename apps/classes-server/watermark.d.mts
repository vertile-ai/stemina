import type postgres from 'postgres';
export function watermarkRequest(sql: postgres.Sql, workspace: string, account: string, body: unknown): Promise<{ token: string; reference: string } | { seal: string }>;
export function paperReceipt(sql: postgres.Sql, token: string | undefined, workspace: string): Promise<string>;
