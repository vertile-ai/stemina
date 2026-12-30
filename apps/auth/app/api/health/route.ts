import { sql } from '../../../lib/db';
import { emailHealth } from '../../../lib/email-log';

// Public liveness for monitors (Stemina scripts/prod-smoke.mjs): the function and this product's database answer, plus
// email counts only, never an address: sign-in / verification emails that failed or that Resend refused for its quota
// in the last 30 minutes, and Resend sends today (lib/email-log.ts). `email` is null until migration 0003 has run.
// A database failure is a 503 with no detail.
export const dynamic = 'force-dynamic';

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

export async function GET() {
  try {
    await sql`select 1`;
  } catch {
    return json({ ok: false, db: 'down' }, 503);
  }
  return json({ ok: true, db: 'up', email: await emailHealth() });
}
