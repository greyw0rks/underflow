import { createHash, randomBytes } from "node:crypto";
import { Resolver } from "node:dns/promises";
import type { PoolClient } from "pg";
import { controls, Problem } from "./teamControls";

export const accessActions = new Set([
  "access",
  "issueKey",
  "revokeKey",
  "startDomain",
  "checkDomain",
  "removeDomain",
  "importDraft",
  "discardDraft",
]);
export const hashKey = (key: string) =>
  createHash("sha256").update(key).digest("hex");
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function ensure(test: unknown, message: string, status = 400): asserts test {
  if (!test) throw new Problem(status, message);
}
export async function access(
  c: PoolClient,
  actor: string,
  org: string,
  b: Record<string, unknown>,
) {
  const query = async (sql: string, args: unknown[] = [org]) =>
    (await c.query(sql, args)).rows;
  const log = (subject?: string) =>
    query(
      "INSERT INTO underflow_team.journal(org,actor,action,subject) VALUES($1,$2,$3,$4)",
      [org, actor, b.action, subject],
    );
  const active = "revoked IS NULL AND expires>now()";
  if (b.action === "access") {
    const keys = await query(
      "SELECT id,label,scope,expires,last_used FROM underflow_team.api_keys WHERE org=$1 AND " +
        active +
        " ORDER BY expires DESC",
    );
    const [domain] = await query(
      "SELECT domain,proof,expires,verified FROM underflow_team.domains WHERE org=$1",
    );
    const inbox =
      await query(`SELECT i.id,k.label,i.draft,i.created,i.expires FROM underflow_team.inbox i JOIN underflow_team.api_keys k ON i.key_id=k.id
 WHERE k.org=$1 AND k.revoked IS NULL AND k.expires>now() AND i.expires>now() AND i.draft IS NOT NULL ORDER BY i.created`);
    if (inbox.length) await log("drafts");
    return { keys, domain, inbox };
  }
  if (b.action === "issueKey") {
    ensure(
      typeof b.label === "string" &&
        /^[a-zA-Z0-9][a-zA-Z0-9 ._-]{0,47}$/.test(b.label),
      "Use a short integration label.",
    );
    ensure(
      b.scope === "read" || b.scope === "propose",
      "Choose a valid scope.",
    );
    const [total] = await query(
      "SELECT count(*) AS n FROM underflow_team.api_keys WHERE org=$1 AND " +
        active,
    );
    ensure(Number(total.n) < 10, "Revoke an active key first.", 429);
    const secret = "uf97_" + randomBytes(32).toString("hex");
    const [key] = await query(
      "INSERT INTO underflow_team.api_keys(org,owner,label,digest,scope) VALUES($1,$2,$3,$4,$5) RETURNING id",
      [org, actor, b.label, hashKey(secret), b.scope],
    );
    await log(key.id);
    return { secret };
  }
  if (b.action === "startDomain") {
    const domain =
      typeof b.domain === "string" ? b.domain.trim().toLowerCase() : "";
    ensure(
      domain.length <= 240 &&
        /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain),
      "Use a domain such as example.org without a scheme or path.",
    );
    await query("DELETE FROM underflow_team.domains WHERE org=$1");
    await query(
      "INSERT INTO underflow_team.domains(org,domain,proof,expires) VALUES($1,$2,$3,now()+interval '24 hours')",
      [
        org,
        domain,
        "underflow-verification=" + randomBytes(24).toString("hex"),
      ],
    );
    await log(domain);
    return { ok: true };
  }
  if (b.action === "removeDomain") {
    await query("DELETE FROM underflow_team.domains WHERE org=$1");
    await log();
    return { ok: true };
  }
  if (b.action === "checkDomain") {
    const [row] = await query(
      "SELECT domain,proof FROM underflow_team.domains WHERE org=$1 AND verified IS NULL AND expires>now()",
    );
    ensure(row, "Request a fresh verification record.", 409);
    const resolver = new Resolver({ timeout: 3000, tries: 1 });
    const records = await resolver
      .resolveTxt("_underflow." + row.domain + ".")
      .catch(() => []);
    ensure(
      records.some((parts) => parts.join("") === row.proof),
      "Matching TXT record not found. Check the value and DNS propagation.",
      409,
    );
    await query(
      "DELETE FROM underflow_team.domains WHERE domain=$1 AND verified IS NOT NULL AND expires<=now()",
      [row.domain],
    );
    const [done] = await query(
      "UPDATE underflow_team.domains SET verified=clock_timestamp(),expires=clock_timestamp()+interval '30 days' WHERE org=$1 AND expires>clock_timestamp() RETURNING org",
    );
    ensure(done, "Challenge expired.", 409);
    await log(row.domain);
    return { ok: true };
  }
  ensure(typeof b.id === "string" && uuid.test(b.id), "Invalid identifier.");
  if (b.action === "revokeKey") {
    const [key] = await query(
      "UPDATE underflow_team.api_keys SET revoked=now() WHERE org=$1 AND id=$2 AND revoked IS NULL RETURNING id",
      [org, b.id],
    );
    ensure(key, "Unknown key.", 404);
    await query(
      "UPDATE underflow_team.inbox SET draft=NULL WHERE key_id=$1 AND draft IS NOT NULL",
      [b.id],
    );
    await log(b.id);
    return { ok: true };
  }
  const [item] = await query(
    `SELECT i.draft,i.revision FROM underflow_team.inbox i JOIN underflow_team.api_keys k ON k.id=i.key_id
 WHERE k.org=$1 AND i.id=$2 AND i.draft IS NOT NULL AND i.expires>now() AND k.expires>now() AND k.revoked IS NULL FOR UPDATE OF i`,
    [org, b.id],
  );
  ensure(item, "Draft unavailable.", 409);
  let id = null;
  if (b.action === "importDraft") {
    const result = await controls(c, actor, org, "owner", {
      action: "propose",
      draft: item.draft,
      revision: item.revision,
    });
    if (!("id" in result)) throw new Problem(409, "Could not propose.");
    id = result.id;
  } else ensure(b.action === "discardDraft", "Invalid action.");
  await query(
    "UPDATE underflow_team.inbox SET draft=NULL,request=$2 WHERE id=$1",
    [b.id, id],
  );
  await log(b.id);
  return { id };
}
