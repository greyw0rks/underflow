import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import pg from "pg";
import { verifyEvent } from "../../sdk/events.ts";
import { api } from "../../sdk/index.ts";
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (["./teamPlan", "../../sdk/index", "../../sdk/schedules"].includes(id))
      return next(id + ".ts", ctx);
    return next(id, ctx);
  },
});
const { tick, payrollHealth } = await import("../../src/lib/automation.ts");
hooks.deregister();
export async function automation({ op, o, e, a, v, org, draft }) {
  assert.equal(process.env.TEAM_ORIGIN, "http://127.0.0.1:3089");
  assert.match(
    process.env.TEAM_DATABASE_URL,
    /^postgresql:\/\/underflow_team_app@localhost\/postgres\?host=/,
  );
  const db = new pg.Pool({ connectionString: process.env.TEAM_DATABASE_URL });
  const request = {
    revision: 1,
    runs: 4,
    draft: {
      ...draft,
      program: "grants",
      days: 7,
      start: Math.floor(Date.now() / 1000) + 1800,
    },
  };
  const original = globalThis.fetch;
  try {
    assert.deepEqual(await payrollHealth(db), {
      stale: true,
      overdue: false,
      skipped: false,
      expired: false,
      backlog: false,
    });
    await db.query(
      "INSERT INTO underflow_team.worker_runs(trigger_type,created,missed,verified) VALUES('schedule',0,0,0)",
    );
    assert.equal((await payrollHealth(db)).stale, false);
    const resp = await fetch(
      process.env.TEAM_ORIGIN + "/api/internal/payroll",
      { method: "POST" },
    );
    assert.equal(resp.status, 401);
    await op(v, "schedulePayroll", request, 403);
    await op(e, "schedulePayroll", { ...request, runs: 13 }, 400);
    const cycle = await op(e, "schedulePayroll", request);
    const board = await op(a, "approvals");
    assert.equal(board.cycles[0].remaining, 3);
    assert.equal(board.rows.filter((r) => r.cycle === cycle.id).length, 1);
    assert.equal((await op(e, "approvals")).rows.length, 1);
    await db.query(
      "UPDATE underflow_team.cycles SET starts=date_trunc('second',now()+interval '4 hours') WHERE id=$1",
      [cycle.id],
    );
    const ticks = await Promise.all([tick(db), tick(db)]);
    assert.equal(ticks[0].created + ticks[1].created, 1);
    assert.equal(ticks[0].webhooks, "disabled");
    await db.query(
      "UPDATE underflow_team.cycles SET starts=now()-interval '1 hour' WHERE id=$1",
      [cycle.id],
    );
    assert.equal((await payrollHealth(db)).backlog, true);
    assert.equal((await tick(db)).missed, 1);
    assert.equal((await payrollHealth(db)).skipped, true);
    assert.equal((await payrollHealth(db)).backlog, false);
    await op(o, "stopPayroll", cycle);
    assert.equal((await op(e, "approvals")).rows.length, 0);
    const ledger = await op(a, "history");
    assert.equal(
      ledger.rows.filter(
        (r) => r.cycle === cycle.id && r.status === "cancelled",
      ).length,
      2,
    );
    assert.equal(ledger.missed[0].subject, cycle.id + " / 1");
    assert(!JSON.stringify(ledger).includes("csv"));
    await op(v, "history", {}, 403);
    await op(e, "linkAward", { award: "0", label: "test" }, 400);
    const key = "test-fixture-signature-only-32-bytes";
    Object.assign(process.env, {
      UNDERFLOW_WEBHOOK_URL: "https://hooks.example.invalid/underflow",
      UNDERFLOW_WEBHOOK_ORG: org,
      UNDERFLOW_WEBHOOK_SECRET: key,
      UNDERFLOW_WEBHOOK_SINCE: "2020-01-01T00:00:00Z",
    });
    const deliveries = [];
    globalThis.fetch = async (url, init) => {
      assert.equal(String(url), process.env.UNDERFLOW_WEBHOOK_URL);
      const raw = init.body,
        t = init.headers["x-underflow-timestamp"],
        sig = init.headers["x-underflow-signature"];
      const data = verifyEvent(raw, t, sig, key);
      assert.throws(() => verifyEvent(raw + " ", t, sig, key));
      assert.throws(() => verifyEvent(raw, t, sig, key, Number(t) + 301));
      assert.deepEqual(Object.keys(data).sort(), [
        "created",
        "id",
        "type",
        "version",
      ]);
      deliveries.push(data);
      return new Response(null, {
        status: deliveries.length === 1 ? 500 : 204,
      });
    };
    assert.equal((await tick(db)).failures, 1);
    assert(deliveries.some((r) => r.type === "payrollDue"));
    assert.equal((await tick(db)).webhooks, 0);
    await db.query(
      "UPDATE underflow_team.deliveries SET retry_at=now() WHERE delivered IS NULL",
    );
    assert.equal((await tick(db)).webhooks, 1);
    assert.equal(deliveries[0].id, deliveries.at(-1).id);
    const sdk = api("https://example.invalid", async () =>
      Response.json({ version: 1, chainId: 97, streams: [] }),
    );
    assert.deepEqual((await sdk.streams()).streams, []);
    await assert.rejects(sdk.milestone("0"));
    console.log(
      "PASS scheduled request race, missed periods, cancellation, webhook privacy, retries, signatures and SDK",
    );
  } finally {
    globalThis.fetch = original;
    await db.end();
  }
}
