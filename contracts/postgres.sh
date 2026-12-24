#!/usr/bin/env bash
set -euo pipefail
umask 077
root="$(pwd)/.local"
bin="$root/pg/usr/lib/postgresql/17/bin"
export PGDATA="$root/data" PGHOST="$root" PGPORT=55497 PGUSER=postgres
if [[ ! -x "$bin/pg_ctl" ]]; then
  (cd "$root"; apt-get download postgresql-17; dpkg-deb -x postgresql-17*.deb pg)
fi
if [[ ! -f "$PGDATA/PG_VERSION" ]]; then
  "$bin/initdb" -U postgres --auth-local=trust --auth-host=scram-sha-256 --locale=C.UTF-8 >/dev/null
  printf "listen_addresses='127.0.0.1'\nport=55497\nunix_socket_directories='%s'\n" "$root" >> "$PGDATA/postgresql.conf"
fi
"$bin/pg_ctl" status >/dev/null || "$bin/pg_ctl" -l "$root/database.log" start
psql -X -v ON_ERROR_STOP=1 -d postgres -f contracts/index.sql >/dev/null
if grep -q '^DATABASE_URL=$' .env.local; then
  pass=$(openssl rand -hex 32)
  psql -X -v ON_ERROR_STOP=1 -d postgres <<SQL
CREATE ROLE underflow_web LOGIN PASSWORD '$pass';
GRANT USAGE ON SCHEMA underflow_private TO underflow_web;
GRANT SELECT ON underflow_private.bsc_receipts TO underflow_web;
SQL
  sed -i "s#^DATABASE_URL=\$#DATABASE_URL=postgresql://underflow_web:$pass@127.0.0.1:55497/postgres#" .env.local
fi
