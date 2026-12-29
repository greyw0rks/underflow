import type { PoolClient } from "pg";
import { createHash } from "node:crypto";
import { parseUnits } from "viem";
import { teamPlan, type Draft } from "./teamPlan";
export class Problem extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
function check(
  ok: unknown,
  status = 400,
  message = "Invalid approval request.",
): asserts ok {
  if (!ok) throw new Problem(status, message);
}
function units(input: unknown) {
  check(typeof input === "string" && /^\d{1,14}(\.\d{1,6})?$/.test(input));
  const n = parseUnits(input, 6);
  check(n > 0n && n < 2n ** 64n);
  return n;
}
const denied = "Your team role does not allow this action.";
export async function controls(
  c: PoolClient,
  actor: string,
  org: string,
  role: string,
  b: Record<string, unknown>,
) {
  const admin = role === "owner" || role === "admin";
  const action = b.action;
  const query = async (sql: string, args: unknown[] = []) =>
    (await c.query(sql, args)).rows;
  const log = (subject?: string) =>
    query(
      "INSERT INTO underflow_team.journal(org,actor,action,subject) VALUES($1,$2,$3,$4)",
      [org, actor, action, subject ?? null],
    );
  check(admin || role === "editor", 403, denied);
  if (action === "audit" || action === "exportAudit") {
    check(admin, 403, denied);
    const cursor = b.before ?? null;
    check(
      cursor === null ||
        (typeof cursor === "string" && /^[1-9]\d{0,17}$/.test(cursor)),
    );
    const limit = action === "audit" ? 30 : 1000;
    const rows = await query(
      "SELECT seq,created,actor,action,subject FROM underflow_team.journal WHERE org=$1 AND ($2::bigint IS NULL OR seq<$2) ORDER BY seq DESC LIMIT $3",
      [org, cursor, limit + 1],
    );
    const more = rows.length > limit;
    if (more) rows.pop();
    await log(rows.length ? rows[0].seq + "-" + rows.at(-1).seq : "empty");
    return { rows, more };
  }
  if (action === "policy") {
    check(role === "owner", 403, denied);
    const cap = units(b.limit),
      daily = units(b.daily);
    check(
      cap <= daily && (b.quorum === 1 || b.quorum === 2),
      400,
      "Daily limit must cover one plan. Choose one or two reviewers.",
    );
    const [updated] = await query(
      `INSERT INTO underflow_team.policies(org,per_plan,daily,quorum) VALUES($1,$2,$3,$4)
   ON CONFLICT(org) DO UPDATE SET per_plan=$2,daily=$3,quorum=$4,revision=underflow_team.policies.revision+1 RETURNING revision`,
      [org, cap, daily, b.quorum],
    );
    await log("revision " + updated.revision + " / quorum " + b.quorum);
    return { ok: true };
  }
  // team() holds the organization row lock through commit, including role changes.
  const [policy] = await query(
    "SELECT revision,per_plan,daily,quorum FROM underflow_team.policies WHERE org=$1",
    [org],
  );
  const [usage] = await query(
    `SELECT coalesce(sum(total),0)::text AS spent FROM underflow_team.requests WHERE org=$1 AND released>=date_trunc('day',clock_timestamp(),'UTC')`,
    [org],
  );
  const eligible = `(SELECT count(*)::int FROM underflow_team.votes v JOIN underflow_team.members m ON m.org=r.org AND m.wallet=v.reviewer WHERE v.request=r.id AND m.role IN ('owner','admin') AND v.voted>=m.joined)`;
  if (action === "approvals") {
    const rows = await query(
      `SELECT r.id,maker,fingerprint,expires,created,${eligible} AS votes,
    EXISTS(SELECT FROM underflow_team.votes WHERE request=r.id AND reviewer=$2) AS voted
    FROM underflow_team.requests r WHERE org=$1 AND ($3 OR maker=$2) AND state='open' AND expires>clock_timestamp() AND revision=$4 ORDER BY created DESC`,
      [org, actor, admin, policy?.revision],
    );
    await log();
    return { policy, spent: admin ? usage.spent : undefined, rows };
  }
  check(policy, 409, "The owner must set spending limits first.");
  const prepare = (maker: string, input = b.draft) => {
    try {
      const plan = teamPlan(input as Draft, maker);
      const fingerprint = createHash("sha256")
        .update(JSON.stringify([org, maker, policy.revision, plan.draft]))
        .digest("hex");
      return { ...plan, fingerprint };
    } catch {
      throw new Problem(
        400,
        "Invalid plan or start time. Check recipients and schedule.",
      );
    }
  };
  if (action === "propose") {
    check(b.revision === policy.revision, 409, "Refresh the policy.");
    const plan = prepare(actor);
    check(
      plan.total <= BigInt(policy.per_plan),
      409,
      "Plan exceeds the team limit.",
    );
    const [existing] = await query(
      `SELECT count(*)::int AS n FROM underflow_team.requests WHERE org=$1 AND revision=$2 AND state='open' AND expires>clock_timestamp()`,
      [org, policy.revision],
    );
    check(existing.n < 50, 429, "Resolve pending plans first.");
    const [row] = await query(
      "INSERT INTO underflow_team.requests(org,maker,revision,fingerprint,total,draft) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
      [org, actor, policy.revision, plan.fingerprint, plan.total, plan.draft],
    );
    await log(row.id);
    return { id: row.id };
  }
  check(
    typeof b.id === "string" &&
      /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(b.id),
  );
  const [r] = await query(
    `SELECT r.*,${eligible} AS votes FROM underflow_team.requests r WHERE org=$1 AND id=$2 AND state='open' AND expires>clock_timestamp() AND revision=$3`,
    [org, b.id, policy.revision],
  );
  check(r, 409, "Request expired, closed or superseded.");
  const maker = actor === r.maker;
  if (action === "review") {
    check(admin || maker, 403, denied);
    await log(r.id);
    return { draft: r.draft, fingerprint: r.fingerprint };
  }
  if (action === "cancelPlan" || action === "reject") {
    check(action === "cancelPlan" ? maker : admin && !maker, 403, denied);
    await query("UPDATE underflow_team.requests SET state=$2 WHERE id=$1", [
      r.id,
      maker ? "cancelled" : "rejected",
    ]);
  } else if (action === "approve") {
    check(admin && !maker, 403, "A different owner or admin must approve.");
    check(
      b.fingerprint === r.fingerprint &&
        prepare(r.maker, r.draft).fingerprint === r.fingerprint,
      409,
      "Plan does not match.",
    );
    const votes = await query(
      "INSERT INTO underflow_team.votes(request,reviewer) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING reviewer",
      [r.id, actor],
    );
    check(votes.length, 409, "Already approved.");
  } else {
    check(action === "release" && maker, 403, denied);
    check(r.votes >= policy.quorum, 409, "More approvals required.");
    const plan = prepare(actor, r.draft);
    check(
      b.fingerprint === r.fingerprint &&
        plan.fingerprint === r.fingerprint &&
        plan.total === BigInt(r.total),
      409,
      "Plan does not match.",
    );
    check(
      plan.total <= BigInt(policy.per_plan) &&
        plan.total + BigInt(usage.spent) <= BigInt(policy.daily),
      409,
      "Spending limit exceeded.",
    );
    await query(
      "UPDATE underflow_team.requests SET state='released',released=clock_timestamp() WHERE id=$1",
      [r.id],
    );
  }
  await log(r.id);
  return { ok: true };
}
