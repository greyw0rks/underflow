#!/usr/bin/env bash
set -eu
# Isolated, socket-only PostgreSQL. No connection to the remote ledger.
bin=${PGBIN:-"$PWD/.local/pg/usr/lib/postgresql/17/bin"}
root=$(mktemp -d "$PWD/.local/recovery-XXXXXX")
"$bin/initdb" -D "$root/data" -U postgres --auth-local=trust --auth-host=reject --locale=C.UTF-8 >/dev/null
"$bin/pg_ctl" -D "$root/data" -o "-c listen_addresses='' -k $root" -l "$root/test.log" start
trap '"$bin/pg_ctl" -D "$root/data" stop >/dev/null' EXIT
db(){ psql -X -h "$root" -U postgres -d postgres -p 5432 -v ON_ERROR_STOP=1 "$@"; }
restore(){ db -q -f contracts/p1/restore.sql; }
restore
before=$(db -Atc 'SELECT count(*) FROM underflow_recovery.receipts')
db -c "DELETE FROM underflow_recovery.receipts WHERE block_number=(SELECT min(block_number) FROM underflow_recovery.receipts)"
db -c "UPDATE underflow_recovery.receipts SET block_hash='0x'||repeat('0',64)"
restore
restore
[[ "$(db -Atc 'SELECT count(*) FROM underflow_recovery.receipts')" = "$before" ]]
db -Atc 'SELECT row_to_json(r) FROM underflow_recovery.receipts r' > "$root/result"
node --input-type=module - "$root/result" <<'JS'
import fs from 'node:fs';
import assert from 'node:assert/strict';
const rows=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(line=>JSON.parse(line));
const expected=JSON.parse(fs.readFileSync('.local/recovered-receipts.json'));
const key=r=>r.transaction_hash+':'+r.log_index;
const map=new Map(rows.map(r=>[key(r),{...r,block_number:String(r.block_number)}]));
for(const row of expected)assert.deepEqual(map.get(key(row)),row);
console.log('PASS missing row, stale block hashes and repeat recovery',rows.length)
JS
