#!/usr/bin/env bash
set -eu
npm --prefix sdk run build
# Isolated, socket-only PostgreSQL. No connection to the remote ledger.
bin=${PGBIN:-"$PWD/.local/pg/usr/lib/postgresql/17/bin"}
root=$(mktemp -d "$PWD/.local/teams-XXXXXX")
"$bin/initdb" -D "$root/data" -U postgres --auth-local=trust --auth-host=reject --no-sync --locale=C.UTF-8 >/dev/null
"$bin/pg_ctl" -D "$root/data" -o "-c listen_addresses='' -k $root" -l "$root/test.log" start
trap '"$bin/pg_ctl" -D "$root/data" stop >/dev/null' EXIT
db(){ psql -X -h "$root" -U postgres -d postgres -p 5432 -v ON_ERROR_STOP=1 "$@"; }
db -q -f contracts/teams.sql
db -q -f contracts/p2/contacts.sql
db -q -f contracts/p2/mail.sql
db -q -1 -f contracts/p2/governance.sql
db -q -1 -f contracts/p2/automation.sql
db -q -1 -f contracts/p2/execution.sql
db -q -1 -f contracts/p2/access.sql
export TEAM_DATABASE_URL="postgresql://underflow_team_app@localhost/postgres?host=$(node -p 'encodeURIComponent(process.argv[1])' "$root")"
export BSC_TESTNET_RPC_URL=http://127.0.0.1:3090
unset UNDERFLOW_WEBHOOK_SECRET UNDERFLOW_WEBHOOK_ORG UNDERFLOW_WEBHOOK_URL UNDERFLOW_WEBHOOK_SINCE
export RESEND_API_KEY=test-fixture RESEND_FROM=underflow@example.invalid
export TEAM_ORIGIN=http://127.0.0.1:3089 UNDERFLOW_ORIGIN=http://127.0.0.1:3089
export TEST_TXT="$root/txt"
node contracts/p2/origins.mjs
NODE_OPTIONS="--require=$PWD/contracts/p2/dns-fixture.cjs" node_modules/.bin/next start -H 127.0.0.1 -p 3089 --keepAliveTimeout 65000 > "$root/next.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true; "$bin/pg_ctl" -D "$root/data" stop >/dev/null' EXIT
for i in {1..90}; do curl -fsS "$TEAM_ORIGIN/app/team" -o /dev/null 2>/dev/null && break; sleep 1; done
kill -0 "$server"
node --experimental-strip-types contracts/p2/receipt-test.mjs
node --experimental-strip-types contracts/p2/report-test.mjs
node --experimental-strip-types contracts/p2/session.mjs
node contracts/p2/validate-access.mjs
PATH="$HOME/.foundry/bin:$PATH" node contracts/p2/contract-login.mjs
node --experimental-strip-types contracts/p2/browser.cjs
node contracts/p2/gate.cjs
if [ "${UI:-}" ]; then node contracts/p1/ui.cjs; fi
