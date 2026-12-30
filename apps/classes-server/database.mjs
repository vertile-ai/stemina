import { createHash } from "node:crypto";
import { join } from "node:path";
import postgres from "postgres";
import { DEFAULT_TIME_ZONE } from "./time-zone.mjs";

export const hashKey = value => createHash("sha256").update(value).digest("hex");

export function database(data) {
  if (!process.env.DATABASE_URL) process.loadEnvFile(join(data, "database.env"));
  if (!process.env.DATABASE_URL) throw new Error("Configure the Play DATABASE_URL.");
  return postgres(process.env.DATABASE_URL, { max: 4 });
}

// An account always has a time zone (time-zone.mjs): Adelaide until its first signed-in visit finds the visitor's.
export async function insertAccount(sql, { key, ...profile }) {
  profile = profile.timeZone ? profile : { ...profile, timeZone: DEFAULT_TIME_ZONE };
  await sql`insert into classes_accounts (id, profile, key_hash)
    values (${profile.id}, ${sql.json(profile)}, ${hashKey(key)})`;
}
