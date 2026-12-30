import { reconcile } from "@/lib/execution";
import { Pool } from "pg";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { tick, payrollHealth } from "@/lib/automation";
export const runtime = "nodejs";
const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
let db: Pool | undefined;
export async function POST(req: Request) {
  const token = req.headers.get("authorization");
  if (!token?.startsWith("Bearer ")) return new Response(null, { status: 401 });
  let trigger: string;
  let backup = false;
  try {
    const { payload } = await jwtVerify(token.slice(7), keys, {
      issuer,
      audience: "underflow-payroll-97",
      algorithms: ["RS256"],
      maxTokenAge: "5m",
    });
    backup =
      payload.workflow_ref ===
      "greyw0rks/underflow/.github/workflows/underflow-health.yml@refs/heads/main";
    if (
      payload.repository_id !== "1510278015" ||
      (!backup &&
        payload.workflow_ref !==
          "greyw0rks/underflow/.github/workflows/payroll.yml@refs/heads/main") ||
      payload.ref !== "refs/heads/main" ||
      !["schedule", "workflow_dispatch"].includes(String(payload.event_name))
    )
      throw Error();
    trigger = String(payload.event_name);
  } catch {
    return new Response(null, { status: 403 });
  }
  try {
    if (!process.env.TEAM_DATABASE_URL) throw Error();
    db ??= new Pool({
      connectionString: process.env.TEAM_DATABASE_URL,
      max: 2,
      connectionTimeoutMillis: 10000,
      statement_timeout: 8000,
    });
    const before = await payrollHealth(db);
    if (backup && !before.stale)
      return Response.json(
        { standby: true },
        { headers: { "Cache-Control": "no-store" } },
      );
    const result = await tick(db);
    const verified = await reconcile(db);
    const after = await payrollHealth(db);
    if (!result.failedTeams)
      await db.query(
        "INSERT INTO underflow_team.worker_runs(trigger_type,created,missed,verified) VALUES($1,$2,$3,$4)",
        [trigger, result.created, result.missed, verified],
      );
    return Response.json(
      {
        ...result,
        verified,
        backup,
        overdue: before.overdue,
        skipped: after.skipped,
        expired: after.expired,
        backlog: after.backlog,
      },
      {
        headers: { "Cache-Control": "no-store" },
        status: result.failures || result.failedTeams ? 502 : 200,
      },
    );
  } catch {
    return new Response(null, { status: 503 });
  }
}
