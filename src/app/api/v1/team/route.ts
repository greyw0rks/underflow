import { Pool } from "pg";
import { hashKey } from "@/lib/access";
import { teamPlan, type Draft } from "@/lib/teamPlan";
import { Problem } from "@/lib/teamControls";

export const runtime = "nodejs";
let pool: Pool | undefined;
function reply(data: object, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Authorization" },
  });
}
async function handle(req: Request, write: boolean) {
  const header = req.headers.get("authorization") || "";
  if (!/^Bearer uf97_[a-f0-9]{64}$/.test(header))
    return reply({ error: "Bearer key required." }, 401);
  if (!process.env.TEAM_DATABASE_URL)
    return reply({ error: "Teams unavailable." }, 503);
  const nonce = req.headers.get("idempotency-key") || "";
  let raw = "";
  if (write) {
    if (!/^[a-zA-Z0-9_-]{12,80}$/.test(nonce))
      return reply({ error: "Use a unique Idempotency-Key." }, 400);
    if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
      return reply({ error: "JSON required." }, 415);
    if (Number(req.headers.get("content-length")) > 8192)
      return reply({ error: "Draft too large." }, 413);
    const reader = req.body?.getReader();
    if (!reader) return reply({ error: "Missing draft." }, 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        return reply({ error: "Draft too large." }, 413);
      }
      chunks.push(value);
    }
    raw = Buffer.concat(chunks).toString("utf8");
  }
  pool ??= new Pool({
    connectionString: process.env.TEAM_DATABASE_URL,
    max: 3,
    connectionTimeoutMillis: 7000,
    statement_timeout: 8000,
  });
  const c = await pool.connect();
  try {
    const digest = hashKey(header.slice(7));
    const query = async (sql: string, params: unknown[]) =>
      (await c.query(sql, params)).rows;
    await c.query("BEGIN");
    // Lock in the same order as revocation and membership changes.
    const [team] = await query(
      "SELECT o.id,o.name FROM underflow_team.organizations o JOIN underflow_team.api_keys k ON k.org=o.id WHERE k.digest=$1 AND k.revoked IS NULL AND k.expires>now() FOR UPDATE OF o",
      [digest],
    );
    if (!team) throw new Problem(401, "Key unavailable.");
    const [key] = await query(
      `UPDATE underflow_team.api_keys k SET hits=CASE WHEN window_start<now()-interval '1 minute' THEN 1 ELSE hits+1 END,
 window_start=CASE WHEN window_start<now()-interval '1 minute' THEN now() ELSE window_start END,last_used=now()
 WHERE digest=$1 AND revoked IS NULL AND expires>clock_timestamp() AND EXISTS(SELECT 1 FROM underflow_team.members m WHERE m.org=k.org AND m.wallet=k.owner AND m.role='owner')
 RETURNING id,owner,scope,hits`,
      [digest],
    );
    if (!key) throw new Problem(401, "Key unavailable.");
    if (key.hits > 60) throw new Problem(429, "Retry in a minute.");
    await c.query("SAVEPOINT operation");
    const finish = async (data: object, status = 200) => {
      await c.query("COMMIT");
      return reply({ version: 1, chainId: 97, ...data }, status);
    };
    try {
      if (!write) {
        const [verified] = await query(
          "SELECT domain,expires FROM underflow_team.domains WHERE org=$1 AND verified IS NOT NULL AND expires>now()",
          [team.id],
        );
        const requests = await query(
          `SELECT r.id,r.created,r.released,r.expires,
 CASE WHEN r.signers IS NOT NULL THEN 'treasury' WHEN r.state='released' THEN coalesce(e.status,'authorized')
 WHEN r.state!='open' THEN r.state WHEN r.revision!=p.revision THEN 'superseded' WHEN r.expires<=now() THEN 'expired' ELSE 'open' END AS status
 FROM underflow_team.requests r JOIN underflow_team.policies p ON p.org=r.org LEFT JOIN underflow_team.executions e ON e.request=r.id
 WHERE r.org=$1 ORDER BY r.created DESC LIMIT 100`,
          [team.id],
        );
        const drafts = await query(
          "SELECT id,created,expires,request,CASE WHEN request IS NOT NULL THEN 'submitted' WHEN expires<=now() THEN 'expired' WHEN draft IS NULL THEN 'discarded' ELSE 'waiting' END AS status FROM underflow_team.inbox WHERE key_id=$1 ORDER BY created DESC LIMIT 100",
          [key.id],
        );
        return await finish({
          team: team.name,
          verified: verified || null,
          requests,
          drafts,
        });
      }
      if (key.scope !== "propose")
        throw new Problem(403, "Draft scope required.");
      const hash = hashKey(raw);
      const [existing] = await query(
        "SELECT id,payload_hash,expires FROM underflow_team.inbox WHERE key_id=$1 AND nonce=$2",
        [key.id, nonce],
      );
      if (existing) {
        if (existing.payload_hash !== hash)
          throw new Problem(
            409,
            "Idempotency key reused for a different draft.",
          );
        return await finish({ id: existing.id, expires: existing.expires });
      }
      const [policy] = await query(
        "SELECT revision,per_plan,treasury FROM underflow_team.policies WHERE org=$1",
        [team.id],
      );
      if (!policy) throw new Problem(409, "Set a team policy first.");
      let plan;
      try {
        const draft = JSON.parse(raw) as Draft;
        if (
          Object.keys(draft).sort().join(",") !==
          "csv,days,periods,program,start"
        )
          throw Error();
        plan = teamPlan(draft, key.owner);
      } catch {
        throw new Problem(400, "Invalid payment draft.");
      }
      if (
        plan.total > BigInt(policy.per_plan) ||
        (policy.treasury && plan.draft.program === "recurring")
      )
        throw new Problem(409, "Draft outside policy.");
      const [count] = await query(
        "SELECT count(*) AS n FROM underflow_team.inbox i JOIN underflow_team.api_keys k ON i.key_id=k.id WHERE k.org=$1 AND i.expires>now() AND i.draft IS NOT NULL",
        [team.id],
      );
      if (Number(count.n) >= 30) throw new Problem(429, "Inbox full.");
      const [row] = await query(
        "INSERT INTO underflow_team.inbox(key_id,nonce,payload_hash,draft,revision) VALUES($1,$2,$3,$4,$5) RETURNING id,expires",
        [key.id, nonce, hash, plan.draft, policy.revision],
      );
      await query(
        "INSERT INTO underflow_team.journal(org,actor,action,subject) VALUES($1,$2,'apiDraft',$3)",
        [team.id, "key/" + key.id, row.id],
      );
      return await finish(row, 201);
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      await c.query("ROLLBACK TO SAVEPOINT operation");
      await c.query("COMMIT");
      return reply({ error: e.message }, e.status);
    }
  } catch (e) {
    await c.query("ROLLBACK");
    if (e instanceof Problem) return reply({ error: e.message }, e.status);
    throw e;
  } finally {
    c.release();
  }
}
function request(req: Request, write: boolean) {
  return handle(req, write).catch(() =>
    reply({ error: "Team API unavailable." }, 503),
  );
}
export function GET(req: Request) {
  return request(req, false);
}
export function POST(req: Request) {
  return request(req, true);
}
