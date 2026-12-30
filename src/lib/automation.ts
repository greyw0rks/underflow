import { createHash, createHmac } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { teamPlan, type Draft } from "./teamPlan";
export const fingerprint = (
  org: string,
  maker: string,
  revision: number,
  draft: Draft,
) =>
  createHash("sha256")
    .update(JSON.stringify([org, maker, revision, draft]))
    .digest("hex");

// Caller holds the organization lock. Reloading the dashboard also catches up if a tick was missed.
export async function materialize(c: PoolClient, org: string) {
  const { rows } = await c.query(
    `SELECT t.*,extract(epoch FROM t.starts)::bigint AS epoch FROM underflow_team.cycles t
 JOIN underflow_team.policies p ON p.org=t.org AND p.revision=t.revision
 JOIN underflow_team.members m ON m.org=t.org AND m.wallet=t.maker AND m.role!='viewer'
 WHERE t.org=$1 AND NOT stopped AND remaining>0 AND starts<=now()+interval '24 hours' ORDER BY starts FOR UPDATE OF t`,
    [org],
  );
  let created = 0,
    missed = 0;
  for (const t of rows) {
    const at = Number(t.epoch),
      now = Math.floor(Date.now() / 1000);
    let advance = 1;
    const log = async (action: string, subject: string) =>
      c.query(
        "INSERT INTO underflow_team.journal(org,actor,action,subject) VALUES($1,$2,$3,$4)",
        [org, t.maker, action, subject],
      );
    if (at <= now) {
      advance = Math.min(
        t.remaining,
        Math.floor((now - at) / (t.days * 86400)) + 1,
      );
      await log("payrollMissed", t.id + " / " + advance);
      missed += advance;
    } else {
      const plan = teamPlan({ ...t.draft, start: at }, t.maker);
      if (plan.total !== BigInt(t.total))
        throw Error("Scheduled total changed");
      const {
        rows: [request],
      } = await c.query(
        `INSERT INTO underflow_team.requests(org,maker,revision,fingerprint,total,draft,cycle,expires)
 SELECT $1::uuid,$2::text,$3::int,$4::text,$5::numeric,$6::jsonb,$7::uuid,$8::timestamptz WHERE (SELECT count(*) FROM underflow_team.requests WHERE org=$1 AND revision=$3 AND state='open' AND expires>now())<50 RETURNING id`,
        [
          org,
          t.maker,
          t.revision,
          fingerprint(org, t.maker, t.revision, plan.draft),
          plan.total,
          plan.draft,
          t.id,
          t.starts,
        ],
      );
      if (!request) continue;
      await log("payrollDue", request.id);
      created++;
    }
    await c.query(
      "UPDATE underflow_team.cycles SET remaining=remaining-$2,starts=starts+days*$2*interval '24 hours' WHERE id=$1",
      [t.id, advance],
    );
  }
  return { created, missed };
}
// Only aggregate booleans leave the worker. Include catch-up work done by the dashboard.
export async function payrollHealth(db: Pool) {
  const {
    rows: [row],
  } = await db.query<{
    stale: boolean;
    overdue: boolean;
    skipped: boolean;
    expired: boolean;
    backlog: boolean;
  }>(`SELECT
  NOT EXISTS(SELECT 1 FROM underflow_team.worker_runs WHERE finished>=now()-interval '90 minutes') AS stale,
  EXISTS(SELECT 1 FROM underflow_team.worker_runs) AND NOT EXISTS(SELECT 1 FROM underflow_team.worker_runs WHERE finished>=now()-interval '2 hours') AS overdue,
  EXISTS(SELECT 1 FROM underflow_team.journal WHERE action='payrollMissed' AND created>=now()-interval '24 hours') AS skipped,
  EXISTS(SELECT 1 FROM underflow_team.requests r JOIN underflow_team.policies p ON p.org=r.org AND p.revision=r.revision WHERE r.cycle IS NOT NULL AND r.state='open' AND r.expires BETWEEN now()-interval '24 hours' AND now()) AS expired,
  EXISTS(SELECT 1 FROM underflow_team.cycles t JOIN underflow_team.policies p ON p.org=t.org AND p.revision=t.revision JOIN underflow_team.members m ON m.org=t.org AND m.wallet=t.maker AND m.role!='viewer' WHERE NOT t.stopped AND t.remaining>0 AND t.starts<=now()+interval '2 hours') AS backlog`);
  return row;
}
export async function tick(db: Pool) {
  await db.query(
    "UPDATE underflow_team.inbox SET draft=NULL WHERE draft IS NOT NULL AND (expires<=now() OR key_id IN (SELECT id FROM underflow_team.api_keys WHERE expires<=now() OR revoked IS NOT NULL))",
  );
  const { rows } = await db.query(
    `SELECT t.org FROM underflow_team.cycles t JOIN underflow_team.policies p ON t.org=p.org AND t.revision=p.revision JOIN underflow_team.members m ON m.org=t.org AND m.wallet=t.maker AND m.role!='viewer' WHERE NOT stopped AND remaining>0 AND starts<=now()+interval '24 hours' GROUP BY t.org ORDER BY min(starts) LIMIT 50`,
  );
  let created = 0,
    missed = 0,
    failedTeams = 0;
  for (const { org } of rows) {
    const c = await db.connect();
    try {
      await c.query("BEGIN");
      const locked = await c.query(
        "SELECT id FROM underflow_team.organizations WHERE id=$1 FOR UPDATE SKIP LOCKED",
        [org],
      );
      const result = locked.rowCount ? await materialize(c, org) : null;
      await c.query("COMMIT");
      if (result) {
        created += result.created;
        missed += result.missed;
      }
    } catch {
      await c.query("ROLLBACK");
      failedTeams++;
    } finally {
      c.release();
    }
  }
  return { created, missed, failedTeams, ...(await deliver(db)) };
}
async function deliver(db: Pool) {
  const {
    UNDERFLOW_WEBHOOK_URL: url,
    UNDERFLOW_WEBHOOK_SECRET: secret,
    UNDERFLOW_WEBHOOK_ORG: org,
    UNDERFLOW_WEBHOOK_SINCE: since,
  } = process.env;
  if (!url && !secret && !org && !since)
    return { webhooks: "disabled", failures: 0 };
  if (
    !url ||
    !secret ||
    secret.length < 32 ||
    !org ||
    !since ||
    !Number.isFinite(Date.parse(since))
  )
    throw Error("Incomplete webhook configuration");
  const dest = new URL(url);
  if (dest.protocol !== "https:" || dest.username || dest.password)
    throw Error("HTTPS required");
  // The operator chooses one fixed endpoint, organization and earliest opt-in time.
  await db.query(
    `INSERT INTO underflow_team.deliveries(event) SELECT seq FROM underflow_team.journal j
 WHERE org=$1 AND created>=$2 AND action IN ('payrollDue','payrollMissed','schedulePayroll','stopPayroll','propose','approve','release','reject','cancelPlan')
 AND NOT EXISTS(SELECT FROM underflow_team.deliveries WHERE event=j.seq) ORDER BY seq LIMIT 100 ON CONFLICT DO NOTHING`,
    [org, since],
  );
  const { rows } = await db.query(
    `WITH due AS (SELECT d.event FROM underflow_team.deliveries d JOIN underflow_team.journal j ON j.seq=d.event WHERE j.org=$1 AND j.created>=$2 AND delivered IS NULL AND attempts<6 AND retry_at<=now() ORDER BY event LIMIT 20 FOR UPDATE OF d SKIP LOCKED)
 UPDATE underflow_team.deliveries d SET attempts=attempts+1,retry_at=now()+interval '30 minutes'*power(2,attempts)
 FROM due,underflow_team.journal j WHERE d.event=due.event AND j.seq=d.event RETURNING d.event,j.action,j.created`,
    [org, since],
  );
  let failures = 0;
  await Promise.all(
    rows.map(async (r) => {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const body = JSON.stringify({
        version: 1,
        id: r.event,
        type: r.action,
        created: r.created,
      });
      const signature = createHmac("sha256", secret)
        .update(timestamp + "." + body)
        .digest("hex");
      try {
        const result = await fetch(dest, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(5000),
          headers: {
            "content-type": "application/json",
            "x-underflow-signature": "v1=" + signature,
            "x-underflow-timestamp": timestamp,
          },
          body,
        });
        await result.body?.cancel();
        if (!result.ok) throw Error();
        await db.query(
          "UPDATE underflow_team.deliveries SET delivered=now() WHERE event=$1",
          [r.event],
        );
      } catch {
        failures++;
      }
    }),
  );
  return { webhooks: rows.length, failures };
}
