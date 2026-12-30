import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

// DATABASE_READ_ONLY=1 opens every connection read-only, so the database refuses writes (scripts/recommend-preview.mts).
export const sql = postgres(process.env.DATABASE_URL!, process.env.DATABASE_READ_ONLY === '1' ? { connection: { options: '-c default_transaction_read_only=on' } } : {});
export const db = drizzle(sql, { schema });
