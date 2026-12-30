// Where the dev-server test scripts (test:api, test:e2e, shoot:app) point, so a worktree never tests the main
// checkout's servers and database by accident. In order:
//   1. WEB_PORT / SERVER_PORT in the environment (set explicitly, or by scripts/dev.sh);
//   2. STEMINA_SLOT=N: server 3100+N, web 5173+10N (scripts/dev.sh's slot ports);
//   3. this checkout's apps/server/.env (PORT, WEB_PORT): dev.sh writes the slot there on first run;
//   4. the main checkout's defaults, 3100 and 5173 — refused in a linked git worktree, which must have a slot.
// The database for direct checks is this checkout's DATABASE_URL (environment, else apps/server/.env, else the slot's).
import { existsSync, readFileSync, statSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const envFile = new URL('../apps/server/.env', import.meta.url);
const dotenv = existsSync(envFile) ? Object.fromEntries([...readFileSync(envFile, 'utf8').matchAll(/^([A-Z_]+)=(.*)$/gm)].map((m) => [m[1], m[2].trim()])) : {};
const slot = process.env.STEMINA_SLOT ? Number(process.env.STEMINA_SLOT) : null;
if (slot != null && !(Number.isInteger(slot) && slot >= 0 && slot <= 9)) throw new Error(`STEMINA_SLOT=${process.env.STEMINA_SLOT}: use 0–9`);

const fromSlot = slot != null ? { web: 5173 + 10 * slot, server: 3100 + slot } : null;
const fromFile = dotenv.PORT || dotenv.WEB_PORT ? { web: Number(dotenv.WEB_PORT ?? 5173), server: Number(dotenv.PORT ?? 3100) } : null;
if (fromSlot && fromFile && (fromSlot.web !== fromFile.web || fromSlot.server !== fromFile.server))
  throw new Error(`STEMINA_SLOT=${slot} means ports ${fromSlot.server}/${fromSlot.web}, but apps/server/.env has ${fromFile.server}/${fromFile.web} (and that checkout's database). Unset STEMINA_SLOT, or fix apps/server/.env.`);
const picked = fromSlot ?? fromFile;
const linkedWorktree = existsSync(`${root}.git`) && statSync(`${root}.git`).isFile();
if (!process.env.WEB_PORT && !picked && linkedWorktree)
  throw new Error('This is a git worktree with no slot: set STEMINA_SLOT=N (or run `STEMINA_SLOT=N pnpm dev` once) so the tests do not hit the main checkout on 3100/5173.');

export const WEB_PORT = Number(process.env.WEB_PORT ?? picked?.web ?? 5173);
export const SERVER_PORT = Number(process.env.SERVER_PORT ?? picked?.server ?? 3100);
export const webBase = `http://localhost:${WEB_PORT}`;
export const serverBase = `http://localhost:${SERVER_PORT}`;
export const DATABASE_URL = process.env.DATABASE_URL ?? dotenv.DATABASE_URL ?? (slot ? `postgres://app:app@127.0.0.1:5432/stemina_slot${slot}` : 'postgres://app:app@127.0.0.1:5432/stemina');
