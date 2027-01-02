# STEMina
> **Source available under the [MIT License with Commons Clause v1.0](LICENSE).**
> You can study, modify, self-host and share STEMina under these terms. You need separate permission to sell a product or service whose value comes entirely or substantially from STEMina’s functionality. This includes offering a paid hosted copy of STEMina. For commercial licensing, contact [hello@stemina.com.au](mailto:hello@stemina.com.au).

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
