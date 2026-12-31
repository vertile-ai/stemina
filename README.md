# STEMina

A TypeScript workspace for STEM lessons, practice, tutoring and multiplayer quizzes. The example catalogue contains four short lessons, four practice questions and twenty timed questions. Ranked matches require two players.

## Run locally

Use Node.js 24, pnpm 10.33 and PostgreSQL 17. Start PostgreSQL on localhost with an app role that can create a development database and install pg_trgm. The local setup uses a fresh database named stemina_example. Keep the example credentials on your own machine.

```sh
pnpm install --frozen-lockfile
pnpm content:check
pnpm dev
```

Open http://localhost:5173 and sign in as `learner@test.com` with the local TEST_ACCOUNT_PASSWORD from `apps/server/.env`. The API runs on port 3100. To explore the static lesson library without a database, run `pnpm landing` and open http://localhost:5174/tools/topics.

## Develop

- Author examples under `packages/content/courses/example` and register the concepts in `packages/content/topics.ts`.
- Run `pnpm typecheck` and `pnpm test` to check the workspace and server.
- Run `pnpm build` for Play and `pnpm build:landing` for the public site.

The server migration is a baseline for an empty local database. Use development credentials only. External identity, email and AI services require separate configuration. School directory sources and attribution are listed in [the data notes](apps/server/data/README.md).

## Review activity

With a read-only `DATABASE_URL`, run `node scripts/activity.mjs --app play --actor USER_ID` or `node scripts/activity.mjs --request REQUEST_ID`. Use `--help` for other filters. The timeline shows browser reports and server audits in order of receipt. Browser events can arrive after a change of account. Use the audit entry to identify who performed a server action. Keep identifiers private.

Play and Classes return an `X-Request-Id` on API responses. To export request spans, set `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` to the HTTPS OTLP/HTTP traces URL (including `/v1/traces`) and `STEMINA_OTLP_TOKEN` to its bearer secret on the servers only. The optional export sends route patterns, status, timing, deployment and correlation IDs. Never expose the receiver secret in a browser build.
