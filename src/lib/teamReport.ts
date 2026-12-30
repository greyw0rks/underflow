import type { PoolClient } from "pg";
export type ReportFilter = { days: number; scope: "all" | "payroll" };
export type ReportRow = {
  day: string;
  category: "Scheduled payroll" | "Recurring" | "Grants" | "Batch";
  status: string;
  count: number;
};
export type Report = ReportFilter & {
  asOf: string;
  since: string;
  rows: ReportRow[];
  skipped: number;
  active: number;
  upcoming: number;
};
export type Amounts = {
  requested: string;
  authorized: string;
  today: string;
  cap: string | null;
};

// Shared with History. A treasury authorization is not a confirmed deposit.
export const requestStatus = `CASE WHEN r.signers IS NOT NULL THEN 'treasury' WHEN r.state='released' THEN coalesce(e.status,'authorized') WHEN r.state!='open' THEN r.state
 WHEN p.revision!=r.revision THEN 'superseded' WHEN r.expires<=now() THEN 'expired'
 WHEN (SELECT count(*) FROM underflow_team.votes v WHERE v.request=r.id)>=p.quorum THEN 'approved' ELSE 'awaiting votes' END`;

const since =
  "(date_trunc('day', now(), 'UTC') - ($2::int-1)*interval '24 hours')";
const filter = `r.org=$1 AND r.created>=${since} AND r.created<=now()
 AND ($3::boolean=false OR r.cycle IS NOT NULL OR r.draft->>'program'='recurring')`;
export async function teamReport(
  c: PoolClient,
  org: string,
  { days, scope }: ReportFilter,
  amounts: boolean,
) {
  const args = [org, days, scope === "payroll"];
  if (amounts) {
    const {
      rows: [totals],
    } = await c.query<Amounts>(
      `SELECT
 coalesce(sum(r.total),0)::text AS requested,
 coalesce(sum(r.total) FILTER(WHERE r.released IS NOT NULL),0)::text AS authorized,
 (SELECT coalesce(sum(total),0)::text FROM underflow_team.requests WHERE org=$1 AND released>=date_trunc('day',now(),'UTC')) AS today,
 (SELECT daily::text FROM underflow_team.policies WHERE org=$1) AS cap
 FROM underflow_team.requests r WHERE ${filter}`,
      args,
    );
    return totals;
  }
  const { rows } = await c.query<ReportRow>(
    `SELECT to_char(r.created AT TIME ZONE 'UTC','YYYY-MM-DD') AS day,
 CASE WHEN r.cycle IS NOT NULL THEN 'Scheduled payroll' WHEN r.draft->>'program'='recurring' THEN 'Recurring' WHEN r.draft->>'program'='grants' THEN 'Grants' ELSE 'Batch' END AS category,
 ${requestStatus} AS status,count(*)::int AS count
 FROM underflow_team.requests r JOIN underflow_team.policies p ON p.org=r.org
 LEFT JOIN underflow_team.executions e ON e.request=r.id
 WHERE ${filter} GROUP BY 1,2,3 ORDER BY 1 DESC,2,3`,
    args,
  );
  const {
    rows: [stats],
  } = await c.query(
    `SELECT now() AS "asOf",to_char(${since} AT TIME ZONE 'UTC','YYYY-MM-DD') AS since,
 (SELECT coalesce(sum(split_part(subject,' / ',2)::int),0)::int FROM underflow_team.journal
 WHERE org=$1 AND action='payrollMissed' AND created BETWEEN ${since} AND now() AND subject ~ ' / [0-9]+$') AS skipped,
 count(*)::int AS active,
 count(*) FILTER(WHERE t.starts>now() AND t.starts<=now()+interval '168 hours')::int AS upcoming
 FROM underflow_team.cycles t JOIN underflow_team.policies p ON p.org=t.org AND p.revision=t.revision
 JOIN underflow_team.members m ON m.org=t.org AND m.wallet=t.maker AND m.role!='viewer'
 WHERE t.org=$1 AND NOT t.stopped AND t.remaining>0`,
    [org, days],
  );
  return { days, scope, rows, ...stats };
}
