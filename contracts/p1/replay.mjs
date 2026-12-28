// Metadata only. Never write to the Goldsky table or load delegate credentials.
import assert from "node:assert/strict";
import fs from "node:fs";
import pg from "pg";
import { createPublicClient, http, parseAbi, parseEventLogs } from "viem";
import { bscTestnet } from "viem/chains";
import { matchActivity } from "../../src/lib/settlement.ts";
import { reconcileLaunch } from "../../src/lib/launch-receipts.ts";
import { legacy, v2, nextEscrow } from "../../src/lib/deployments.ts";
import { launch, cash } from "../../src/lib/launch.ts";
import history from "./history.json" with { type: "json" };
const client = createPublicClient({
  chain: bscTestnet,
  transport: http(process.env.BSC_TESTNET_RPC_URL, { timeout: 12000 }),
});
const abi = parseAbi([
  "event ConfidentialTransfer(address indexed from,address indexed to,bytes32 indexed amount)",
  "function count() view returns(uint256)",
  "function paymentCount() view returns(uint256)",
]);
const key = (row) => row.transaction_hash.toLowerCase() + ":" + row.log_index;
const fields = [
  "block_number",
  "block_hash",
  "transaction_hash",
  "log_index",
  "token_address",
  "from_address",
  "to_address",
  "amount_handle",
];
const equal = (a, b) =>
  fields.every(
    (k) => String(a[k]).toLowerCase() === String(b[k]).toLowerCase(),
  );
const file = ".local/recovered-receipts.json";
const load = (f) => JSON.parse(fs.readFileSync(f));
async function main() {
  assert.equal(await client.getChainId(), 97);
  const head = await client.getBlock();
  assert(
    Math.abs(Date.now() / 1000 - Number(head.timestamp)) < 180,
    "Stale RPC head",
  );
  const db = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 12000,
    statement_timeout: 15000,
  });
  await db.connect();
  let indexed;
  try {
    const role = (
      await db.query(`SELECT
   has_table_privilege('underflow_private.bsc_testnet_transfers','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') OR
   has_any_column_privilege('underflow_private.bsc_testnet_transfers','SELECT,UPDATE,INSERT') OR
   has_table_privilege('underflow_private.bsc_receipts','INSERT,UPDATE,DELETE') OR
   has_schema_privilege('underflow_private','CREATE') OR pg_has_role(relowner,'MEMBER') AS excessive
 FROM pg_class WHERE oid='underflow_private.bsc_testnet_transfers'::regclass`)
    ).rows[0];
    assert.equal(role?.excessive, false, "Use the read-only web role");
    indexed = (
      await db.query(
        "SELECT " +
          fields.join(",") +
          " FROM underflow_private.bsc_receipts WHERE block_number < $1",
        [String(head.number)],
      )
    ).rows;
  } finally {
    await db.end();
  }
  fs.mkdirSync(".local", { recursive: true, mode: 0o700 });
  const previous = fs.existsSync(file) ? load(file) : [];
  const extras = process.argv.slice(2);
  const hashes = [
    ...new Set(
      [
        ...history,
        ...previous.map((r) => r.transaction_hash),
        ...indexed.map((r) => r.transaction_hash),
        ...extras,
      ].map((h) => h.toLowerCase()),
    ),
  ];
  const recovered = new Map(),
    counts = { v1: 0, v2: 0, next: 0, launch: 0 },
    opened = new Set(),
    payments = new Set(),
    rounds = new Set();
  async function replay(hash) {
    assert.match(hash, /^0x[a-f0-9]{64}$/);
    const receipt = await client.getTransactionReceipt({ hash });
    assert.equal(receipt.transactionHash.toLowerCase(), hash);
    assert.equal(receipt.status, "success");
    assert(receipt.blockNumber < head.number);
    const block = await client.getBlock({ blockNumber: receipt.blockNumber });
    assert.equal(block.hash, receipt.blockHash, "Orphaned receipt");
    const rows = parseEventLogs({
      abi,
      logs: receipt.logs,
      eventName: "ConfidentialTransfer",
    }).map((t) => ({
      block_number: String(receipt.blockNumber),
      block_hash: block.hash,
      transaction_hash: hash,
      log_index: t.logIndex,
      token_address: t.address,
      from_address: t.args.from,
      to_address: t.args.to,
      amount_handle: t.args.amount,
    }));
    const save = (kind, event) => {
      const row = rows.find((r) => r.log_index === event.log);
      assert(row && !recovered.has(key(row)));
      recovered.set(key(row), row);
      counts[kind]++;
    };
    for (const [version, address] of [
      ["v1", legacy],
      ["v2", v2],
      ["next", nextEscrow],
    ]) {
      for (const event of matchActivity(receipt, rows, address, cash)) {
        if (event.kind === "opened") opened.add(version + ":" + event.id);
        if (event.payment) payments.add(version + ":" + event.payment);
        save(version, event);
      }
    }
    for (const event of reconcileLaunch(receipt, rows, launch, cash)) {
      if (event.kind === "Inventory funded") rounds.add(event.id);
      save("launch", event);
    }
  }
  for (let i = 0; i < hashes.length; i += 3)
    await Promise.all(hashes.slice(i, i + 3).map(replay));
  const total = (address, functionName = "count") =>
    client.readContract({
      address,
      abi,
      functionName,
      blockNumber: head.number - 1n,
    });
  const [a, b, p, n, d, q] = await Promise.all([
    total(legacy),
    total(v2),
    total(v2, "paymentCount"),
    total(launch),
    total(nextEscrow),
    total(nextEscrow, "paymentCount"),
  ]);
  const gaps = [];
  for (const [prefix, size, seen] of [
    ["v1:", a, opened],
    ["v2:", b, opened],
    ["v2:", p, payments],
    ["next:", d, opened],
    ["next:", q, payments],
    ["", n, rounds],
  ])
    for (let i = 1n; i <= size; i++)
      if (!seen.has(prefix + i))
        gaps.push([
          seen === rounds ? "round" : seen === payments ? "payment" : "opening",
          prefix + i,
        ]);
  for (const hash of hashes)
    assert(
      [...recovered.values()].some((r) => r.transaction_hash === hash),
      "No matching operation in " + hash,
    );
  const remote = new Map(indexed.map((r) => [key(r), r]));
  const missing = [],
    changed = [];
  for (const [id, row] of recovered)
    if (!remote.has(id)) missing.push(id);
    else if (!equal(row, remote.get(id))) changed.push(id);
  const unmatched = [...remote.keys()].filter((k) => !recovered.has(k));
  const report = {
    head: String(head.number),
    counts,
    missing,
    changed,
    unmatched,
    duplicates: indexed.length - remote.size,
    gaps,
  };
  console.log(JSON.stringify(report));
  assert(
    !gaps.length && !unmatched.length && !report.duplicates,
    "Incomplete coverage or duplicate input, previous snapshot preserved",
  );
  const sorted = [...recovered.values()].sort(
    (a, b) =>
      Number(a.block_number) - Number(b.block_number) ||
      a.log_index - b.log_index,
  );
  assert(sorted.length >= history.length);
  const tmp = file + "." + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(sorted, null, 2), {
    mode: 0o600,
    flag: "wx",
  });
  fs.renameSync(tmp, file);
  if (missing.length || changed.length) process.exitCode = 2;
}
main().catch((e) => {
  console.error(
    "Replay failed",
    e.name,
    e instanceof assert.AssertionError
      ? e.message.slice(0, 95)
      : "Check chain and read-only database access",
  );
  process.exitCode = 1;
});
