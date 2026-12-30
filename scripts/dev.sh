#!/usr/bin/env bash
# Set up and start local development on a fresh clone, or just start it again. Every step checks first and skips
# work that is already done, so run it any time:
#   pnpm dev     set up whatever is missing, then start the server (3100) and the web app (5173)
#   pnpm dev:setup   set up only
# Needs Node 24, pnpm and a running local PostgreSQL 17 on 127.0.0.1:5432 (brew services start postgresql@17).
#
# Parallel worktrees: STEMINA_SLOT=N (1–9) gives this checkout its own ports and database, so several can run at
# once against the one local Postgres: server 3100+N, web 5173+10N, database stemina_slotN. The slot is written
# into apps/server/.env the first time; later runs read it back from there.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
SERVER=$ROOT/apps/server
START=1
[ "${1:-}" = --no-start ] && START=0

step() { printf '\n== %s\n' "$*"; }
ok() { printf '   %s\n' "$*"; }
die() { printf '\nError: %s\n' "$*" >&2; exit 1; }

step "Tools"
command -v node >/dev/null || die "Node is not installed."
command -v pnpm >/dev/null || die "pnpm is not installed (corepack enable)."
ok "node $(node -v), pnpm $(pnpm -v)"

step "Dependencies"
cd "$ROOT"
if [ ! -f node_modules/.modules.yaml ] || [ pnpm-lock.yaml -nt node_modules/.modules.yaml ]; then
  pnpm install --frozen-lockfile
  ok "installed"
else
  ok "up to date"
fi

step "apps/server/.env"
if [ -f "$SERVER/.env" ]; then
  ok "exists"
else
  SLOT=${STEMINA_SLOT:-0}
  SP=$((3100 + SLOT)); WP=$((5173 + 10 * SLOT)); DBN=stemina_example; [ "$SLOT" = 0 ] || DBN=stemina_example_slot$SLOT
  sed -e "s#^PORT=.*#PORT=$SP#" \
      -e "s#^DATABASE_URL=.*#DATABASE_URL=postgres://app:app@127.0.0.1:5432/$DBN#" \
      -e "s#^BETTER_AUTH_URL=.*#BETTER_AUTH_URL=http://localhost:$SP#" \
      -e "s#^CLIENT_ORIGINS=.*#CLIENT_ORIGINS=http://localhost:$WP,http://localhost:8081#" \
      -e "s#^WEB_PORT=.*#WEB_PORT=$WP#" \
      "$SERVER/.env.example" > "$SERVER/.env"
  ok "created from .env.example (slot $SLOT: server $SP, web $WP, database $DBN)"
fi
SERVER_PORT=$(sed -n 's/^PORT=//p' "$SERVER/.env"); SERVER_PORT=${SERVER_PORT:-3100}
WEB_PORT=$(sed -n 's/^WEB_PORT=//p' "$SERVER/.env"); WEB_PORT=${WEB_PORT:-5173}
DB_NAME=$(sed -n 's#^DATABASE_URL=.*/##p' "$SERVER/.env"); DB_NAME=${DB_NAME:-stemina}
export SERVER_PORT WEB_PORT

step "Postgres"
pg_isready -q -h 127.0.0.1 -p 5432 || die "Postgres is not running on 127.0.0.1:5432. Start it with 'brew services start postgresql@17'."
ok "ready on 127.0.0.1:5432"
if ! psql -h 127.0.0.1 -U app -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1; then
  createdb -h 127.0.0.1 -U app "$DB_NAME"
  ok "created database $DB_NAME"
fi

step "Migrations"
cd "$SERVER"
pnpm --silent db:migrate >/dev/null || die "migrations failed; run 'pnpm db:migrate' in apps/server to see why."
ok "database is up to date"

step "Roles, course content, season and test sign-ins"
pnpm --silent seed | sed 's/^/   /'

[ "$START" = 1 ] || { ok "set up; start with: pnpm dev"; exit 0; }

step "Server http://localhost:$SERVER_PORT and web http://localhost:$WEB_PORT (Ctrl+C stops both)"
cd "$ROOT"
exec pnpm --parallel --filter server --filter web dev
