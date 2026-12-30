// Local-only transaction, including records beyond the history screen's first 100.
import assert from "node:assert/strict";
import pg from "pg";
import { teamReport } from "../../src/lib/teamReport.ts";
assert.match(
  process.env.TEAM_DATABASE_URL,
  /^postgresql:\/\/underflow_team_app@localhost\/postgres\?host=/,
);
const client = new pg.Client({
  connectionString: process.env.TEAM_DATABASE_URL,
});
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("SET LOCAL TIME ZONE 'America/Los_Angeles'");
  const {
    rows: [team, other],
  } = await client.query(
    "INSERT INTO underflow_team.organizations(name) VALUES('Reports'),('Separate') RETURNING id",
  );
  for (const { id } of [team, other])
    await client.query(
      "INSERT INTO underflow_team.policies(org,per_plan,daily,quorum) VALUES($1,1000000000000000000,1000000000000000000,1)",
      [id],
    );
  await client.query(
    `INSERT INTO underflow_team.requests(org,maker,revision,draft,fingerprint,total,created,state)
 SELECT CASE WHEN n=106 THEN $2::uuid ELSE $1::uuid END,'private',1,'{"program":"recurring"}','hidden',9007199254740993,
 CASE WHEN n<102 OR n=106 THEN now() ELSE date_trunc('day',now(),'UTC')-
 (CASE n WHEN 102 THEN 6 WHEN 103 THEN 7 WHEN 104 THEN 30 ELSE 90 END)*interval '24 hours' END,'cancelled' FROM generate_series(1,106) AS n`,
    [team.id, other.id],
  );
  for (const [days, count] of [
    [7, 102],
    [30, 103],
    [90, 104],
  ]) {
    const filters = { days, scope: "payroll" };
    const report = await teamReport(client, team.id, filters, false);
    assert.equal(
      report.rows.reduce((sum, r) => sum + r.count, 0),
      count,
    );
    assert(
      report.rows.every(
        (r) =>
          r.day >= report.since &&
          r.category === "Recurring" &&
          r.status === "cancelled",
      ),
    );
    assert(!/private|hidden|9007199/.test(JSON.stringify(report)));
    const amounts = await teamReport(client, team.id, filters, true);
    assert.equal(amounts.requested, String(9007199254740993n * BigInt(count)));
    assert.equal(amounts.authorized, "0");
  }
  console.log(
    "PASS reports across 100+ requests, exact large sums, UTC boundaries and team isolation",
  );
} finally {
  await client.query("ROLLBACK");
  await client.end();
}
