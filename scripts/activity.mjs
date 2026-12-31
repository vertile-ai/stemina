// Run locally with a read-only DATABASE_URL. Browser rows are reports, never proof of a server action.
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';

const postgres = createRequire(new URL('../apps/server/package.json', import.meta.url))('postgres');
const usage = 'node scripts/activity.mjs [--app play|classes] [--actor ID] [--visit ID] [--request ID] [--limit 1-200]';
const string = { type: 'string' };
let args;
try {
  args = parseArgs({ options: { app: string, actor: string, visit: string, request: string, limit: string, help: { type: 'boolean' } } }).values;
} catch {
  console.error(usage);
  process.exit(1);
}
if (args.help) {
  console.log(usage + '\nSet a read-only DATABASE_URL. Shows the latest 50 events by server receipt time (UTC).'
    + '\nUse the full X-Request-Id with --request. --actor filters audit actors and the session at browser upload time.'
    + '\nA browser batch can cross a sign-in or sign-out. Only the audit identifies the actor of a server action.'
    + '\nOutput contains private identifiers. Do not share it in public issues.');
  process.exit(0);
}
const { app, actor, visit, request } = args;
const limit = Number(args.limit ?? 50);
const identifier = /^[a-zA-Z0-9_.:-]{1,128}$/;
if ((app !== undefined && !['play', 'classes'].includes(app)) || !Number.isInteger(limit) || limit < 1 || limit > 200 ||
    [actor, visit, request].some(id => id !== undefined && !identifier.test(id))) {
  console.error(usage);
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error('Set DATABASE_URL to a read-only database connection.');
  process.exit(1);
}

async function timeline(sql) {
  const scope = sql`app in ('play', 'classes') ${app ? sql`and app = ${app}` : sql``} ${actor ? sql`and actor_id = ${actor}` : sql``}`;
  // A visit ID is browser-supplied. Attach an audit row only for the same authenticated session and request.
  return sql`
    with browser as (
      select id, ts, app, actor_id, actor_role, name, visit_id, session_ref,
        split_part(path, '/', 2) as screen,
        case when name = 'click' then props->>'track'
          when name = 'api_request' then props->>'method'
          when name = 'js_error' then props->>'kind' end as detail,
        case when name = 'api_request' then props->>'requestId' end as request_id,
        case when name = 'api_request' then props->>'status' end as status,
        case when name = 'api_request' then props->>'durationMs' end as duration_ms
      from client_events where ${scope}
        ${visit ? sql`and visit_id = ${visit}` : sql``}
        ${request ? sql`and name = 'api_request' and props->>'requestId' = ${request}` : sql``}
      order by ts desc, id desc limit ${limit}
    )
    select ts, app, source, actor_id, actor_role, name, screen, detail, visit_id, request_id, status, duration_ms, outcome
    from (
      select id, ts, app, 'browser' as source, actor_id, actor_role, name, screen, detail, visit_id, request_id, status, duration_ms, null as outcome
      from browser
      union all
      select id, ts, app, 'audit', actor_id, actor_role, action, null, null, null, request_id, status::text, null, outcome
      from audit_events a where ${scope}
        ${request ? sql`and request_id = ${request}` : sql``}
        ${visit ? sql`and exists (
          select 1 from browser b where b.app = a.app and b.actor_id = a.actor_id
            and b.session_ref = a.session_ref and b.request_id = a.request_id
        )` : sql``}
      order by ts desc, id desc limit ${limit}
    ) recent order by ts, id`;
}

const safe = value => value && identifier.test(value) ? value : undefined;
function format(row) {
  const fields = {
    [row.source === 'audit' ? 'actor' : 'receivedAs']: row.actor_id == null ? 'anonymous' : safe(row.actor_id),
    [row.source === 'audit' ? 'role' : 'receivedRole']: safe(row.actor_role),
    screen: /^[a-z][a-z-]{0,23}$/.test(row.screen ?? '') ? row.screen : undefined,
    detail: /^[a-zA-Z][a-zA-Z_.-]{0,55}$/.test(row.detail ?? '') ? row.detail : undefined,
    outcome: safe(row.outcome), status: /^\d{1,3}$/.test(row.status) ? row.status : undefined,
    durationMs: /^\d{1,9}$/.test(row.duration_ms) ? row.duration_ms : undefined,
    visit: safe(row.visit_id), request: safe(row.request_id),
  };
  const details = Object.entries(fields).filter(([, v]) => v).map(([k, v]) => k + '=' + v);
  return [row.ts.toISOString(), row.app, row.source, safe(row.name), ...details].join(' ');
}

let sql;
try {
  sql = postgres(process.env.DATABASE_URL, { max: 1 });
  const rows = await sql.begin('read only', timeline);
  for (const row of rows) console.log(format(row));
  if (!rows.length) console.log('No matching activity.');
} catch (error) {
  // Driver errors can include connection details and query parameters.
  console.error('Could not read activity.', safe(error.code) ?? 'Check DATABASE_URL and table access.');
  process.exitCode = 1;
} finally {
  await sql?.end();
}
