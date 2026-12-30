// Run once with the old service stopped and the Play schema migration applied.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { database, hashKey, insertAccount } from "./database.mjs";

const data = process.env.CLASSES_DATA || join(homedir(), ".local/share/stemina-classes");
const source = new DatabaseSync(join(data, "classes.sqlite"), { readOnly: true });
const records = source.prepare("select record from classes").all().map(row => JSON.parse(row.record));
const accounts = JSON.parse(readFileSync(join(data, "roster.json"), "utf8"));
const sessions = source.prepare("select * from sessions where expires > ?").all(Date.now());
const db = database(data);
try {
  await db.begin(async sql => {
    for (const account of accounts) await insertAccount(sql, account);
    for (const record of records) await sql`insert into classes_records values (${record.id}, ${sql.json(record)})`;
    for (const s of sessions) await sql`insert into classes_sessions values (${s.hash}, ${s.userId}, ${s.expires})`;
    for (const row of await sql`select * from classes_records`) assert.deepEqual(row.record, records.find(r => r.id === row.id));
    for (const row of await sql`select * from classes_accounts`) {
      const { key, ...profile } = accounts.find(a => a.id === row.id);
      assert.deepEqual(row.profile, profile);
      assert.equal(row.key_hash, hashKey(key));
    }
  });
  console.log(`Verified ${records.length} complete class records and ${accounts.length} accounts.`);
} finally {
  source.close();
  await db.end();
}
