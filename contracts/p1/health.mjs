// Public metadata only, no wallet, RPC credentials or database secrets in CI.
import assert from "node:assert/strict";
const origin =
  process.env.UNDERFLOW_ORIGIN || "https://underflow-g9jg.onrender.com";
const next = "0x49fc14e6c905dad517d6eb770e14b7e316410b92";
async function read(path) {
  const response = await fetch(origin + path, {
    signal: AbortSignal.timeout(75000),
    redirect: "error",
  });
  assert.equal(response.status, 200, path + " unavailable");
  if (!path.startsWith("/api/")) return response.text();
  assert.match(response.headers.get("cache-control") || "", /no-store/);
  return response.json();
}
async function feed(launch) {
  const keys = new Set(),
    rows = [];
  let counts;
  for (let page = 0; page < 100; page++) {
    const data = await read(
      (launch ? "/api/launch/activity?page=" : "/api/live?activity=1&page=") +
        page,
    );
    assert.equal(data.unverified, 0, "Unverified indexed receipts");
    if (!page && !launch) counts = data.paymentCounts;
    const batch = launch ? data.items : data.settlements;
    assert(Array.isArray(batch), "Index unavailable");
    for (const row of batch) {
      const key = row.hash + ":" + row.log;
      assert(!keys.has(key), "Duplicate receipt");
      keys.add(key);
      rows.push(row);
    }
    if (!data.more) return { rows, counts };
  }
  throw Error("Increase monitoring pagination limit");
}
async function check() {
  assert((await read("/app")).includes("UNDERFLOW"), "Dashboard unavailable");
  const [stream, rounds, ledger, launch] = await Promise.all([
    read("/api/live?id=5"),
    read("/api/launch?id=3"),
    feed(false),
    feed(true),
  ]);
  assert.equal(stream.escrow.toLowerCase(), next);
  assert.equal(stream.streams[0].id, "5");
  assert(stream.streams[0].stopped > 0, "Missing cancellation");
  for (const snapshot of [stream, rounds])
    assert(
      Math.abs(Date.now() / 1000 - Number(snapshot.timestamp)) < 180,
      "Stale chain head",
    );
  assert.equal(
    new Set(ledger.rows.filter((r) => r.kind === "opened").map((r) => r.id))
      .size,
    Number(stream.count),
    "Stream funding index behind",
  );
  // One atomic wallet transaction produced two separate funding records.
  const batch = ledger.rows.filter(
    (r) =>
      r.hash ===
      "0x7adb035833e0087cde8f5ea8ed319f1c8f52d130c55661b8b5e9e6073dbf2edf",
  );
  assert.deepEqual(
    batch.map((r) => [r.kind, r.id, Number(r.log)]).sort(),
    [
      ["opened", "7", 15],
      ["opened", "9", 39],
    ],
    "Atomic funding records changed",
  );
  for (const id of ["7", "9"]) {
    assert(
      ledger.rows.some(
        (r) => r.id === id && r.kind === "withdrawal" && r.version === "Next",
      ),
      "Missing batch payout #" + id,
    );
  }
  for (const version of ["V2", "Next"]) {
    const payments = ledger.rows.filter(
      (r) => r.payment && r.version === version,
    );
    const count = Number(ledger.counts[version]);
    assert.equal(payments.length, count, version + " payment index behind");
    assert.equal(
      new Set(payments.map((p) => p.payment)).size,
      count,
      "Duplicate payment ID",
    );
  }
  assert.equal(
    ledger.rows.filter((r) => r.id === "5" && r.kind === "refund").length >= 2,
    true,
    "Next refunds missing",
  );
  assert.equal(
    new Set(
      launch.rows.filter((r) => r.kind === "Inventory funded").map((r) => r.id),
    ).size,
    Number(rounds.count),
    "Launch rounds missing",
  );
  assert(launch.rows.length >= 23, "Launch history missing");
  assert(ledger.rows.length >= 14, "Stream history missing");
  console.log(
    "Healthy",
    stream.block,
    "stream events",
    ledger.rows.length,
    "Launch events",
    launch.rows.length,
  );
}
for (let attempt = 1; attempt <= 2; attempt++) {
  try {
    await check();
    break;
  } catch (error) {
    console.error(
      "Check",
      attempt,
      error.name,
      error.message.split("\n")[0].slice(0, 120),
    );
    if (attempt === 2) {
      process.exitCode = 1;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 30000));
  }
}
