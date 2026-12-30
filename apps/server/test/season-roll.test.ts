// Season roll and the Christmas season (src/lib/arena.ts: currentSeason, startChristmasSeason), against a temporary
// database on the local Play Postgres (skipped when it is not running). Every call passes `now`, built from the clock
// or from the Christmas constant, so the tests never depend on today's date.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { parseEnv } from 'node:util';
import postgres from 'postgres';

const root = resolve(import.meta.dirname, '../../..');
const envPath = join(root, 'apps/server/.env');
const env = existsSync(envPath) ? parseEnv(readFileSync(envPath, 'utf8')) : {};
const local = env.DATABASE_URL && ['127.0.0.1', 'localhost'].includes(new URL(env.DATABASE_URL).hostname);
let admin: postgres.Sql | undefined, db: postgres.Sql | undefined, dbName = '';
let arena: typeof import('../src/lib/arena');
let league: typeof import('../src/lib/league');
const DAY = 86_400_000;

before(async () => {
  if (local) {
    admin = postgres(env.DATABASE_URL!, { max: 1 });
    try { await admin`select 1`; } catch { await admin.end(); admin = undefined; }
  }
  if (!admin) return;
  dbName = 'play_season_' + randomBytes(6).toString('hex');
  await admin.unsafe(`create database ${dbName}`);
  const url = new URL(env.DATABASE_URL!);
  url.pathname = '/' + dbName;
  db = postgres(url.href, { max: 2, onnotice: () => {} });
  const dir = join(root, 'apps/server/drizzle');
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) await db.unsafe(readFileSync(join(dir, name), 'utf8'));
  process.env.DATABASE_URL = url.href;
  process.env.BETTER_AUTH_URL ||= env.BETTER_AUTH_URL ?? 'http://localhost:3100';
  process.env.BETTER_AUTH_SECRET ||= env.BETTER_AUTH_SECRET ?? 'test-secret-test-secret-test-secret-1';
  arena = await import('../src/lib/arena');
  league = await import('../src/lib/league');
  await db`insert into courses (id, name, short_name, area) values ('c1', 'Course One', 'One', 'chemistry')`;
  // Eight schools: A–D in division 1, E–H in division 2.
  for (const n of 'ABCDEFGH') await db`insert into schools (id, name, state, join_code) values (${'sch' + n}, ${'School ' + n}, 'SA', ${'CODE' + n})`;
  await db`insert into "user" (id, name, email) values ('u1', 'Learner One', 'u1@example.com'), ('u2', 'Learner Two', 'u2@example.com')`;
  const { ensureProfile } = await import('../src/lib/progress');
  await ensureProfile('u1', 'u1@example.com');
  await ensureProfile('u2', 'u2@example.com');
  await db`update profiles set school_id = 'schE', course_ids = ${db.json(['c1'])} where user_id in ('u1', 'u2')`;
});

after(async () => {
  if (db) {
    await (await import('../src/lib/audit')).flushAudit();
    await (await import('../src/db')).sql.end();
  }
  await db?.end();
  if (dbName) await admin!.unsafe(`drop database if exists ${dbName} with (force)`);
  await admin?.end();
});

/** A fresh start: one season and the eight teams in it, with records. */
async function setup(season: { startsAt: Date; endsAt: Date }) {
  await db!`delete from seasons`;
  await db!`insert into seasons (id, number, starts_at, ends_at) values ('s1', 1, ${season.startsAt}, ${season.endsAt})`;
  // Division 1: A 9 pts, B 6, C 3, D 0. Division 2: E 9 (u1 and u2 on it), F 6, G 3, H 0.
  const rows = [...'ABCDEFGH'].map((n, i) => ({ season_id: 's1', school_id: 'sch' + n, course_id: 'c1', division: i < 4 ? 1 : 2, wins: 3 - (i % 4), losses: i % 4, points: 9 - 3 * (i % 4), roster_user_ids: n === 'E' ? ['u1', 'u2'] : [] }));
  for (const r of rows) await db!`insert into league_teams (season_id, school_id, course_id, division, wins, losses, points, roster_user_ids) values (${r.season_id}, ${r.school_id}, ${r.course_id}, ${r.division}, ${r.wins}, ${r.losses}, ${r.points}, ${db!.json(r.roster_user_ids)})`;
}
const teamsOf = async (seasonId: string): Promise<Record<string, postgres.Row>> => Object.fromEntries((await db!`select * from league_teams where season_id = ${seasonId} order by school_id`).map((t) => [t.school_id.slice(3), t]));

test('integration: concurrent first requests after a season ends open one season and carry every school team over', async (t) => {
  if (!db) return t.skip('the local Postgres is not running');
  const now = new Date();
  await setup({ startsAt: new Date(now.getTime() - 85 * DAY), endsAt: new Date(now.getTime() - DAY) });
  const seen = await Promise.all(Array.from({ length: 6 }, () => arena.currentSeason(now)));
  assert.deepEqual([...new Set(seen.map((s) => s.id))], ['s2'], 'every request gets the same new season');
  assert.equal((await db`select count(*)::int n from seasons`)[0].n, 2);
  const teams = await teamsOf('s2');
  assert.equal(Object.keys(teams).length, 8, 'one team per school, not one per request');
  // Top 2 of division 2 (E, F) go up, bottom 2 of division 1 (C, D) go down.
  assert.deepEqual(Object.fromEntries(Object.entries(teams).map(([n, x]) => [n, x.division])), { A: 1, B: 1, C: 2, D: 2, E: 1, F: 1, G: 2, H: 2 });
  assert.ok(Object.values(teams).every((x) => x.wins === 0 && x.losses === 0 && x.points === 0), 'records start at zero');
  assert.deepEqual(teams.E.roster_user_ids, ['u1', 'u2'], 'the roster is kept');
  assert.equal((await db`select count(*)::int n from league_teams where season_id = 's1'`)[0].n, 8, 'the ended season keeps its table');
  // The learner sees their team's table and a fixture to play, without joining again.
  const [view] = await Promise.all(['u1', 'u2', 'u1', 'u2'].map((id) => league.leagueView(id)));
  assert.equal((await db`select count(*)::int n from league_fixtures where season_id = 's2'`)[0].n, 12, 'four teams, a double round robin, written once however many open it together');
  assert.equal(view.division, 1);
  assert.equal(view.table.length, 4);
  assert.ok(view.nextFixture, 'a next fixture');
  assert.equal(view.nextFixture.week, 1);
  assert.ok(view.nextFixture.open, 'week 1 is played from the day of the first view');
});

test('integration: the Christmas season starts once inside the window, never outside it, and rolls into an ordinary season', async (t) => {
  if (!db) return t.skip('the local Postgres is not running');
  const { CHRISTMAS_SEASON, SEASON_WEEKS, currentSeason, seasonName, startChristmasSeason } = arena;
  const inside = new Date(CHRISTMAS_SEASON.startsAt.getTime() + DAY);
  await setup({ startsAt: new Date(inside.getTime() - 30 * DAY), endsAt: new Date(inside.getTime() + 54 * DAY) });
  assert.equal(await startChristmasSeason(new Date(CHRISTMAS_SEASON.startsAt.getTime() - 1)), null, 'before the window: nothing');
  assert.equal(await startChristmasSeason(CHRISTMAS_SEASON.endsAt), null, 'at its end: nothing');
  assert.equal((await db`select count(*)::int n from seasons`)[0].n, 1);

  // Two deploys at once, then a third later: exactly one Christmas season.
  const [a, b] = await Promise.all([startChristmasSeason(inside), startChristmasSeason(inside)]);
  assert.equal([a, b].filter(Boolean).length, 1);
  assert.equal(await startChristmasSeason(new Date(inside.getTime() + DAY)), null);
  // Timestamps are stored as UTC wall time: read them as epoch milliseconds (the raw driver would read local time).
  const seasons = await db`select (extract(epoch from starts_at) * 1000)::float8 as starts, (extract(epoch from ends_at) * 1000)::float8 as ends from seasons order by number`;
  assert.equal(seasons.length, 2);
  assert.equal(seasons[0].ends, inside.getTime(), 'the running season ended now');
  assert.equal(seasons[1].starts, inside.getTime());
  assert.equal(seasons[1].ends, CHRISTMAS_SEASON.endsAt.getTime());
  const xmas = await currentSeason(new Date(inside.getTime() + DAY));
  assert.deepEqual([xmas.number, seasonName(xmas)], [2, 'Christmas']);
  assert.equal(Object.keys(await teamsOf('s2')).length, 8, 'teams carried into the Christmas season');

  // After it ends: an ordinary 12-week season from its end, with the teams still there.
  const after = await currentSeason(new Date(CHRISTMAS_SEASON.endsAt.getTime() + DAY));
  assert.deepEqual([after.number, seasonName(after)], [3, null]);
  assert.equal(after.startsAt.getTime(), CHRISTMAS_SEASON.endsAt.getTime());
  assert.equal(after.endsAt.getTime() - after.startsAt.getTime(), SEASON_WEEKS * 7 * DAY);
  assert.equal(Object.keys(await teamsOf('s3')).length, 8);
  assert.equal(await startChristmasSeason(new Date(CHRISTMAS_SEASON.endsAt.getTime() + DAY)), null, 'after the window: nothing');
});
