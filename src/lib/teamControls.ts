import { teamReport } from "./teamReport";
import { awardSponsor, history } from "./execution";
import type { PoolClient } from "pg";
import { fingerprint as digestPlan, materialize } from "./automation";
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
  if (
    action === "report" ||
    action === "reportAmounts" ||
    action === "exportReport"
  ) {
    check(admin, 403, denied);
    const { days, scope } = b;
    check(
      (days === 7 || days === 30 || days === 90) &&
        (scope === "all" || scope === "payroll"),
      400,
      "Choose a report period and scope.",
    );
    const result = await teamReport(
      c,
      org,
      { days, scope },
      action === "reportAmounts",
    );
    await log(scope + " / " + days + " days");
    return result;
  }
  if (action === "reviewFunding") {
    check(
      typeof b.id === "string" &&
        /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(b.id),
    );
    const [r] = await query(
      "SELECT r.draft,r.created,e.streams FROM underflow_team.requests r JOIN underflow_team.executions e ON e.request=r.id WHERE r.org=$1 AND r.id=$2 AND r.maker=$3 AND e.status='opened'",
      [org, b.id, actor],
    );
    check(r, 403, denied);
    await log(b.id);
    return r;
  }
  if (action === "reviewReserve") {
    check(
      typeof b.id === "string" &&
        /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(b.id),
    );
    const [r] = await query(
      "SELECT maker,signers,draft,created,expires FROM underflow_team.requests WHERE org=$1 AND id=$2 AND signers IS NOT NULL AND state='released'",
      [org, b.id],
    );
    check(
      r && (actor === r.maker || (admin && r.signers.includes(actor))),
      403,
      denied,
    );
    await log(b.id);
    return r;
  }
  if (action === "history") {
    await log();
    return history(c, org, actor, admin);
  }
  if (action === "linkAward") {
    check(
      typeof b.award === "string" &&
        /^[1-9]\d{0,75}$/.test(b.award) &&
        typeof b.label === "string" &&
        b.label.trim().length > 0 &&
        b.label.length <= 60,
    );
    check(
      (await awardSponsor(b.award)) === actor,
      403,
      "Only the onchain sponsor may link this award.",
    );
    await query(
      "INSERT INTO underflow_team.grant_links(org,award,sponsor,label) VALUES($1,$2,$3,$4)",
      [org, b.award, actor, b.label.trim()],
    );
    await log(b.award);
    return { ok: true };
  }
  if (action === "receipt") {
    check(
      typeof b.id === "string" &&
        /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(b.id) &&
        typeof b.tx === "string" &&
        /^0x[0-9a-fA-F]{64}$/.test(b.tx),
    );
    const [request] = await query(
      "SELECT maker FROM underflow_team.requests WHERE org=$1 AND id=$2 AND state='released' AND signers IS NULL",
      [org, b.id],
    );
    check(request && (request.maker === actor || admin), 403, denied);
    const [updated] = await query(
      `INSERT INTO underflow_team.executions AS e(request,tx) VALUES($1,$2)
    ON CONFLICT(request) DO UPDATE SET tx=excluded.tx,status='pending',checked=NULL,submitted=now()
    WHERE e.status!='opened' AND (e.tx=excluded.tx OR $3) RETURNING request`,
      [b.id, b.tx.toLowerCase(), request.maker === actor],
    );
    check(
      updated,
      409,
      "Already matched or only the maker can replace the transaction.",
    );
    await log(b.id + " / " + b.tx.toLowerCase());
    return { ok: true };
  }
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
    check(
      b.treasury !== true || b.quorum === 2,
      400,
      "Treasury requires two reviewers.",
    );
    const [updated] = await query(
      `INSERT INTO underflow_team.policies(org,per_plan,daily,quorum,treasury) VALUES($1,$2,$3,$4,$5)
   ON CONFLICT(org) DO UPDATE SET per_plan=$2,daily=$3,quorum=$4,treasury=$5,revision=underflow_team.policies.revision+1 RETURNING revision`,
      [org, cap, daily, b.quorum, b.treasury === true],
    );
    await log(
      "revision " +
        updated.revision +
        " / quorum " +
        b.quorum +
        (b.treasury === true ? " / treasury" : " / direct"),
    );
    return { ok: true };
  }
  // team() holds the organization row lock through commit, including role changes.
  const [policy] = await query(
    "SELECT revision,per_plan,daily,quorum,treasury FROM underflow_team.policies WHERE org=$1",
    [org],
  );
  const [usage] = await query(
    `SELECT coalesce(sum(total),0)::text AS spent FROM underflow_team.requests WHERE org=$1 AND released>=date_trunc('day',clock_timestamp(),'UTC')`,
    [org],
  );
  const eligible = `(SELECT count(*)::int FROM underflow_team.votes v JOIN underflow_team.members m ON m.org=r.org AND m.wallet=v.reviewer WHERE v.request=r.id AND m.role IN ('owner','admin') AND v.voted>=m.joined)`;
  if (action === "stopPayroll") {
    check(
      typeof b.id === "string" &&
        /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(b.id),
    );
    const [stopped] = await query(
      "UPDATE underflow_team.cycles SET stopped=true WHERE org=$1 AND id=$2 AND (maker=$3 OR $4) AND NOT stopped RETURNING id",
      [org, b.id, actor, admin],
    );
    check(stopped, 403, denied);
    await query(
      "UPDATE underflow_team.requests SET state='cancelled' WHERE org=$1 AND cycle=$2 AND state='open'",
      [org, b.id],
    );
    await log(b.id);
    return { ok: true };
  }
  if (action === "approvals") {
    await materialize(c, org);
    const cycles = await query(
      "SELECT id,maker,starts,days,remaining FROM underflow_team.cycles WHERE org=$1 AND ($2 OR maker=$3) AND revision=$4 AND NOT stopped AND remaining>0 ORDER BY starts",
      [org, admin, actor, policy?.revision],
    );
    const rows = await query(
      `SELECT r.id,cycle,maker,fingerprint,expires,created,${eligible} AS votes,
    EXISTS(SELECT FROM underflow_team.votes WHERE request=r.id AND reviewer=$2) AS voted
    FROM underflow_team.requests r WHERE org=$1 AND ($3 OR maker=$2) AND state='open' AND expires>clock_timestamp() AND revision=$4 ORDER BY created DESC`,
      [org, actor, admin, policy?.revision],
    );
    await log();
    return { cycles, policy, spent: admin ? usage.spent : undefined, rows };
  }
  check(policy, 409, "The owner must set spending limits first.");
  const prepare = (maker: string, input = b.draft) => {
    try {
      const plan = teamPlan(input as Draft, maker);
      if (policy.treasury && plan.draft.program === "recurring") throw Error();
      const fingerprint = digestPlan(org, maker, policy.revision, plan.draft);
      return { ...plan, fingerprint };
    } catch {
      throw new Problem(
        400,
        "Invalid plan or start time. Check recipients and schedule.",
      );
    }
  };
  if (action === "schedulePayroll") {
    check(policy.revision === b.revision, 409, "Refresh the policy.");
    const plan = prepare(actor);
    const d = plan.draft;
    check(
      d.program === "grants" &&
        [7, 14, 30].includes(d.days) &&
        d.start > Math.floor(Date.now() / 1000) &&
        typeof b.runs === "number" &&
        Number.isInteger(b.runs) &&
        b.runs >= 2 &&
        b.runs <= 12 &&
        d.start + (b.runs - 1) * d.days * 86400 <
          Math.floor(Date.now() / 1000) + 3153600000,
      400,
      "Choose a future start, 7, 14 or 30 days and 2–12 runs.",
    );
    check(
      plan.total <= BigInt(policy.per_plan),
      409,
      "Plan exceeds the team limit.",
    );
    const [{ n }] = await query(
      "SELECT count(*)::int n FROM underflow_team.cycles WHERE org=$1 AND NOT stopped AND remaining>0 AND revision=$2",
      [org, policy.revision],
    );
    check(n < 20, 409, "Limit of 20 schedules reached.");
    const [row] = await query(
      "INSERT INTO underflow_team.cycles(org,maker,revision,draft,total,starts,days,remaining) VALUES($1,$2,$3,$4,$5,to_timestamp($6),$7,$8) RETURNING id",
      [org, actor, policy.revision, d, plan.total, d.start, d.days, b.runs],
    );
    await log(row.id);
    await materialize(c, org);
    return { id: row.id };
  }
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
    if (policy.treasury) {
      check(r.votes < 2, 409, "Two reviewers already selected.");
      check(
        !prepare(r.maker, r.draft).openings.some(
          (row) => row.recipient.toLowerCase() === actor.toLowerCase(),
        ),
        403,
        "Treasury recipients cannot approve their own payroll.",
      );
    }
    const votes = await query(
      "INSERT INTO underflow_team.votes(request,reviewer) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING reviewer",
      [r.id, actor],
    );
    check(votes.length, 409, "Already approved.");
  } else {
    check(
      action === (policy.treasury ? "reserve" : "release") && maker,
      403,
      denied,
    );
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
    const signers = policy.treasury
      ? (
          await query(
            "SELECT reviewer FROM underflow_team.votes WHERE request=$1 ORDER BY reviewer",
            [r.id],
          )
        ).map((v) => v.reviewer)
      : null;
    if (signers) check(signers.length === 2, 409, "Refresh approvals.");
    await query(
      "UPDATE underflow_team.requests SET state='released',released=clock_timestamp(),signers=$2 WHERE id=$1",
      [r.id, signers],
    );
    if (signers) {
      await log(r.id);
      return { signers };
    }
  }
  await log(r.id);
  return { ok: true };
}
