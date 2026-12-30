import { validContract } from "@/lib/contractLogin";
import { access, accessActions } from "@/lib/access";
import { reconcile } from "@/lib/execution";
import { controls, Problem } from "@/lib/teamControls";
import { randomBytes, createHash } from "node:crypto";
import { mailReady, sendMail, notifyTeam } from "@/lib/teamMail";
import { after, NextRequest, NextResponse } from "next/server";
import { Pool, type PoolClient } from "pg";
import {
  createPublicClient,
  getAddress,
  http,
  isAddress,
  hashMessage,
  verifyMessage,
  zeroAddress,
  type Hex,
} from "viem";
import { bscTestnet } from "viem/chains";
import { createSiweMessage } from "viem/siwe";
import { escrowFor, localId } from "@/lib/deployments";
import { liveAbi } from "@/lib/live";

export const runtime = "nodejs";
const renderOrigin = "https://underflow-g9jg.onrender.com";
const customOrigin = "https://underflow.questn.uno";
const configured = process.env.TEAM_ORIGIN || renderOrigin;
const productionOrigins = [renderOrigin, customOrigin];
const loopback = /^http:\/\/(127\.0\.0\.1|localhost):[0-9]{1,5}$/.test(
  configured,
);
const allowedOrigins = loopback
  ? [configured]
  : productionOrigins.includes(configured)
    ? productionOrigins
    : [];
const secure = !loopback;
const sessionName = (secure ? "__Host-" : "") + "uf-session";
const challengeName = (secure ? "__Host-" : "") + "uf-challenge";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const random = () => randomBytes(32).toString("hex");
const rpc = createPublicClient({
  chain: bscTestnet,
  transport: http(process.env.BSC_TESTNET_RPC_URL, {
    timeout: 8000,
    retryCount: 0,
  }),
});
let pool: Pool | undefined;
type Body = Record<string, unknown>;
function requireThat(
  ok: unknown,
  status = 400,
  message = "Invalid request.",
): asserts ok {
  if (!ok) throw new Problem(status, message);
}
function wallet(value: unknown) {
  requireThat(
    typeof value === "string" &&
      isAddress(value) &&
      getAddress(value) !== zeroAddress,
    400,
    "Enter a valid wallet address.",
  );
  return getAddress(value);
}
function name(value: unknown) {
  requireThat(
    typeof value === "string" &&
      value.trim().length >= 2 &&
      value.trim().length <= 60 &&
      !/[\x00-\x1f]/.test(value),
    400,
    "Use 2–60 characters for the team name.",
  );
  return value.trim();
}
function reply(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
}
function cookie(r: NextResponse, key: string, value: string, seconds: number) {
  r.cookies.set(key, value, {
    httpOnly: true,
    sameSite: "strict",
    secure,
    path: "/",
    maxAge: seconds,
  });
}
async function transact<T>(db: Pool, fn: (c: PoolClient) => Promise<T>) {
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    await c.query("SET LOCAL lock_timeout='4s'");
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (error) {
    await c.query("ROLLBACK");
    throw error;
  } finally {
    c.release();
  }
}
const deny = "Your team role does not allow this action.";
async function team(c: PoolClient, actor: string, b: Body) {
  const action = b.action;
  const query = async (sql: string, args: unknown[] = []) =>
    (await c.query(sql, args)).rows;
  if (action === "list") {
    const orgs = await query(
      "SELECT o.id,o.name,m.role FROM underflow_team.organizations o JOIN underflow_team.members m ON m.org=o.id WHERE m.wallet=$1 ORDER BY o.created",
      [actor],
    );
    const invites = await query(
      "SELECT o.id,o.name,i.role,i.inviter,i.expires FROM underflow_team.invites i JOIN underflow_team.organizations o ON o.id=i.org WHERE i.wallet=$1 AND i.expires>now()",
      [actor],
    );
    return { orgs, invites };
  }
  let org = b.org;
  if (action === "create") {
    const label = name(b.name);
    await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [actor]);
    const [count] = await query(
      "SELECT count(*)::int AS n FROM underflow_team.members WHERE wallet=$1 AND role='owner'",
      [actor],
    );
    requireThat(count.n < 20, 429, "Team creation limit reached.");
    const [created] = await query(
      "INSERT INTO underflow_team.organizations(name) VALUES($1) RETURNING id",
      [label],
    );
    org = created.id;
    await query(
      "INSERT INTO underflow_team.members(org,wallet,role) VALUES($1,$2,'owner')",
      [org, actor],
    );
  } else
    requireThat(
      typeof org === "string" &&
        /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(org),
    );
  const [organization] = await query(
    "SELECT id,name FROM underflow_team.organizations WHERE id=$1 FOR UPDATE",
    [org],
  );
  requireThat(organization, 403, deny);
  const event = async (subject?: string) =>
    query(
      "INSERT INTO underflow_team.events(org,actor,action,subject) VALUES($1,$2,$3,$4)",
      [org, actor, action, subject ?? null],
    );
  if (action === "accept" || action === "decline") {
    const [invite] = await query(
      "DELETE FROM underflow_team.invites WHERE org=$1 AND wallet=$2 AND expires>now() RETURNING role",
      [org, actor],
    );
    requireThat(invite, 403, "Invitation expired or withdrawn.");
    if (action === "accept")
      await query(
        "INSERT INTO underflow_team.members(org,wallet,role) VALUES($1,$2,$3)",
        [org, actor, invite.role],
      );
    await event(invite.role);
    return { id: org };
  }
  const [member] = await query(
    "SELECT role,joined,seen FROM underflow_team.members WHERE org=$1 AND wallet=$2",
    [org, actor],
  );
  requireThat(member, 403, deny);
  const owner = member.role === "owner",
    admin = owner || member.role === "admin";
  if (typeof action === "string" && accessActions.has(action)) {
    requireThat(owner, 403, deny);
    return access(c, actor, organization.id, b);
  }
  if (
    typeof action === "string" &&
    [
      "report",
      "reportAmounts",
      "exportReport",
      "reviewFunding",
      "reviewReserve",
      "reserve",
      "history",
      "receipt",
      "linkAward",
      "policy",
      "approvals",
      "schedulePayroll",
      "stopPayroll",
      "review",
      "propose",
      "approve",
      "reject",
      "cancelPlan",
      "release",
      "audit",
      "exportAudit",
    ].includes(action)
  )
    return controls(c, actor, organization.id, member.role, b);
  const contacts = () =>
    query(
      "SELECT wallet,label FROM underflow_team.contacts WHERE org=$1 ORDER BY lower(label)",
      [org],
    );
  if (action === "contacts") return { contacts: await contacts() };
  if (action === "seen") {
    requireThat(typeof b.seq === "string" && /^[1-9]\d{0,17}$/.test(b.seq));
    await query(
      "UPDATE underflow_team.members SET seen=greatest(seen,$3::bigint) WHERE org=$1 AND wallet=$2 AND EXISTS (SELECT 1 FROM underflow_team.events WHERE org=$1 AND seq=$3)",
      [org, actor, b.seq],
    );
    return { id: org };
  }
  if (action === "unsubscribe") {
    await query(
      "DELETE FROM underflow_team.subscriptions WHERE org=$1 AND wallet=$2",
      [org, actor],
    );
    return { id: org };
  }
  if (action === "subscribe") {
    requireThat(mailReady(), 503, "Email delivery is not configured.");
    requireThat(
      typeof b.email === "string" &&
        b.email.length <= 254 &&
        /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,63}$/i.test(b.email),
      400,
      "Check your email address.",
    );
    const email = b.email.toLowerCase();
    await query("SELECT pg_advisory_xact_lock(97,2)");
    await query(
      "DELETE FROM underflow_team.mail_limits WHERE requested<now()-interval '1 hour'",
    );
    await query(
      "DELETE FROM underflow_team.subscriptions WHERE expires<now() AND verified_at IS NULL",
    );
    const [limit] = await query(
      "SELECT count(*)::int AS total,count(*) FILTER(WHERE address_hash=$1 OR wallet=$2)::int AS n FROM underflow_team.mail_limits",
      [digest(email), actor],
    );
    requireThat(
      limit.n < 3 && limit.total < 60,
      429,
      "Verification limit reached. Try later.",
    );
    await query(
      "INSERT INTO underflow_team.mail_limits(address_hash,wallet) VALUES($1,$2)",
      [digest(email), actor],
    );
    const code = randomBytes(12).toString("hex");
    const pending = await query(
      `INSERT INTO underflow_team.subscriptions(org,wallet,email,code_hash,expires) VALUES($1,$2,$3,$4,now()+interval '10 minutes')
     ON CONFLICT(org,wallet) DO UPDATE SET email=excluded.email,code_hash=excluded.code_hash,expires=excluded.expires WHERE underflow_team.subscriptions.verified_at IS NULL RETURNING wallet`,
      [org, actor, email, digest(code)],
    );
    requireThat(
      pending.length,
      409,
      "Unsubscribe before changing your address.",
    );
    return { id: org, verification: { email, code } };
  }
  if (action === "verifyEmail") {
    requireThat(
      typeof b.code === "string" && /^[a-f0-9]{24}$/.test(b.code),
      400,
      "Check the verification code.",
    );
    const result = await query(
      "UPDATE underflow_team.subscriptions SET verified_at=now(),code_hash=NULL,expires=NULL WHERE org=$1 AND wallet=$2 AND expires>now() AND code_hash=$3 RETURNING wallet",
      [org, actor, digest(b.code)],
    );
    requireThat(result.length, 400, "Incorrect or expired code.");
    return { id: org };
  }
  if (action === "read") {
    const [subscription] = await query(
      "SELECT verified_at IS NOT NULL AS verified FROM underflow_team.subscriptions WHERE org=$1 AND wallet=$2 AND (verified_at IS NOT NULL OR expires>now())",
      [org, actor],
    );
    const notifications = await query(
      `
      SELECT seq,action,subject,actor,created,seq>$3::bigint AS unread FROM underflow_team.events
      WHERE org=$1 AND actor<>$2 AND created >= (SELECT joined FROM underflow_team.members WHERE org=$1 AND wallet=$2)
      AND (action IN ('link','unlink','rename','contact','forget','transfer') OR (action='role' AND split_part(subject,' ',1)=$2))
      ORDER BY seq DESC LIMIT 50`,
      [org, actor, member.seen],
    );
    const members = await query(
      "SELECT wallet,role FROM underflow_team.members WHERE org=$1 ORDER BY joined",
      [org],
    );
    const invites = admin
      ? await query(
          "SELECT wallet,role,expires FROM underflow_team.invites WHERE org=$1 AND expires>now() ORDER BY expires",
          [org],
        )
      : [];
    const streams = await query(
      "SELECT stream,sender FROM underflow_team.streams WHERE org=$1 ORDER BY created DESC",
      [org],
    );
    const events = admin
      ? await query(
          "SELECT actor,action,subject,created FROM underflow_team.events WHERE org=$1 ORDER BY created DESC LIMIT 30",
          [org],
        )
      : [];
    return {
      ...organization,
      domain: (
        await query(
          "SELECT domain,expires FROM underflow_team.domains WHERE org=$1 AND verified IS NOT NULL AND expires>now()",
          [org],
        )
      )[0],
      emailStatus: subscription?.verified
        ? "enabled"
        : subscription
          ? "pending"
          : "off",
      mailReady: mailReady(),
      contacts: await contacts(),
      notifications,
      role: member.role,
      members,
      invites,
      streams,
      events,
    };
  }
  if (action === "create") await event();
  else if (action === "contact" || action === "forget") {
    requireThat(admin || member.role === "editor", 403, deny);
    const target = wallet(b.target);
    if (action === "forget") {
      const removed = await query(
        "DELETE FROM underflow_team.contacts WHERE org=$1 AND wallet=$2 RETURNING wallet",
        [org, target],
      );
      requireThat(removed.length, 404, "Contact no longer exists.");
    } else {
      requireThat(
        typeof b.label === "string" &&
          b.label.trim().length >= 2 &&
          b.label.trim().length <= 60 &&
          !/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(b.label),
        400,
        "Use a 2–60 character contact label.",
      );
      const [count] = await query(
        "SELECT count(*)::int AS n FROM underflow_team.contacts WHERE org=$1 AND wallet<>$2",
        [org, target],
      );
      requireThat(count.n < 200, 429, "Team contact limit reached.");
      await query(
        "INSERT INTO underflow_team.contacts(org,wallet,label) VALUES($1,$2,$3) ON CONFLICT(org,wallet) DO UPDATE SET label=EXCLUDED.label",
        [org, target, b.label.trim()],
      );
    }
    await event(target);
  } else if (action === "rename") {
    requireThat(owner, 403, deny);
    await query("UPDATE underflow_team.organizations SET name=$2 WHERE id=$1", [
      org,
      name(b.name),
    ]);
    await event();
  } else if (action === "leave") {
    requireThat(!owner, 403, "Transfer ownership before leaving.");
    await query(
      "DELETE FROM underflow_team.invites WHERE org=$1 AND inviter=$2",
      [org, actor],
    );
    await query(
      "DELETE FROM underflow_team.members WHERE org=$1 AND wallet=$2",
      [org, actor],
    );
    await event();
  } else if (action === "link" || action === "unlink") {
    requireThat(admin || member.role === "editor", 403, deny);
    requireThat(
      typeof b.stream === "string" && /^[1-9]\d{0,35}$/.test(b.stream),
    );
    if (action === "link") {
      const id = BigInt(b.stream);
      requireThat((await rpc.getChainId()) === 97, 503, "Testnet unavailable.");
      const [sender] = await rpc.readContract({
        address: escrowFor(id),
        abi: liveAbi,
        functionName: "streams",
        args: [localId(id)],
      });
      requireThat(sender === actor, 403, "Only the stream sender can link it.");
      await query(
        "INSERT INTO underflow_team.streams(org,stream,sender) VALUES($1,$2,$3)",
        [org, b.stream, actor],
      );
    } else {
      const [deleted] = await query(
        "DELETE FROM underflow_team.streams WHERE org=$1 AND stream=$2 AND (sender=$3 OR $4) RETURNING stream",
        [org, b.stream, actor, admin],
      );
      requireThat(deleted, 403, deny);
    }
    await event(b.stream);
  } else {
    requireThat(admin, 403, deny);
    const target = wallet(b.target);
    requireThat(target !== actor, 400, "Choose another wallet.");
    const [other] = await query(
      "SELECT role FROM underflow_team.members WHERE org=$1 AND wallet=$2",
      [org, target],
    );
    const canAssign = (role: unknown) =>
      role === "viewer" || role === "editor" || (owner && role === "admin");
    if (action === "invite") {
      requireThat(canAssign(b.role), 403, deny);
      requireThat(!other, 409, "Already a member.");
      await query(
        "DELETE FROM underflow_team.invites WHERE org=$1 AND expires<=now()",
        [org],
      );
      const [count] = await query(
        "SELECT count(*)::int AS n FROM underflow_team.invites WHERE org=$1",
        [org],
      );
      requireThat(count.n < 100, 429, "Withdraw pending invitations first.");
      await query(
        "INSERT INTO underflow_team.invites(org,wallet,role,inviter) VALUES($1,$2,$3,$4)",
        [org, target, b.role, actor],
      );
    } else if (action === "withdraw") {
      const [removed] = await query(
        "DELETE FROM underflow_team.invites WHERE org=$1 AND wallet=$2 AND (role!='admin' OR $3) RETURNING role",
        [org, target, owner],
      );
      requireThat(removed, 403, deny);
    } else if (action === "transfer") {
      requireThat(owner && other, 403, deny);
      await query(
        "UPDATE underflow_team.members SET role='admin' WHERE org=$1 AND wallet=$2",
        [org, actor],
      );
      await query(
        "UPDATE underflow_team.members SET role='owner' WHERE org=$1 AND wallet=$2",
        [org, target],
      );
      await query(
        "DELETE FROM underflow_team.invites WHERE org=$1 AND inviter=$2 AND role='admin'",
        [org, actor],
      );
    } else {
      requireThat(other && canAssign(other.role), 403, deny);
      if (action === "remove")
        await query(
          "DELETE FROM underflow_team.members WHERE org=$1 AND wallet=$2",
          [org, target],
        );
      else {
        requireThat(action === "role" && canAssign(b.role), 403, deny);
        await query(
          "UPDATE underflow_team.members SET role=$3 WHERE org=$1 AND wallet=$2",
          [org, target, b.role],
        );
      }
      if ((other.role === "admin" && b.role !== "admin") || action === "remove")
        await query(
          "DELETE FROM underflow_team.invites WHERE org=$1 AND inviter=$2",
          [org, target],
        );
    }
    await event(
      target + (action === "role" || action === "invite" ? " " + b.role : ""),
    );
  }
  return { id: org };
}

export async function POST(request: NextRequest) {
  try {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    const forwarded = request.headers.get("x-forwarded-host");
    // questn-router rewrites Host to the Render backend. Only accept this
    // specific HTTPS mapping. Never derive the SIWE domain from a proxy header.
    const viaRouter =
      host === new URL(renderOrigin).host &&
      forwarded === new URL(customOrigin).host &&
      request.headers.get("x-forwarded-proto") === "https";
    requireThat(
      origin &&
        allowedOrigins.includes(origin) &&
        ((host === new URL(origin).host &&
          (forwarded === null || forwarded === host)) ||
          (origin === customOrigin && viaRouter)),
      403,
      "Origin mismatch.",
    );
    requireThat(
      request.headers.get("content-type")?.split(";")[0] === "application/json",
      415,
    );
    requireThat(Number(request.headers.get("content-length") || 0) < 8192, 413);
    const raw = await request.text();
    requireThat(raw.length < 8192, 413);
    const b: Body = JSON.parse(raw);
    requireThat(b && typeof b.action === "string");
    requireThat(
      process.env.TEAM_DATABASE_URL,
      503,
      "Teams are not configured.",
    );
    pool ??= new Pool({
      connectionString: process.env.TEAM_DATABASE_URL,
      max: 4,
      connectionTimeoutMillis: 10000,
      statement_timeout: 8000,
      idleTimeoutMillis: 20000,
    });
    const db = pool;
    // Preserve existing Render sessions. Only raw random tokens are valid on the
    // legacy path. Each other origin has its own namespace in the shared database.
    const tokenDigest = (kind: "session" | "challenge", key?: string) => {
      if (!key || !/^[0-9a-f]{64}$/.test(key)) return "";
      return origin === renderOrigin && kind === "session"
        ? digest(key)
        : digest([origin, kind, key].join("\n"));
    };
    const token = tokenDigest(
      "session",
      request.cookies.get(sessionName)?.value,
    );
    const challenge = tokenDigest(
      "challenge",
      request.cookies.get(challengeName)?.value,
    );
    if (b.action === "logout") {
      await db.query("DELETE FROM underflow_team.sessions WHERE token=$1", [
        token,
      ]);
      await db.query("DELETE FROM underflow_team.challenges WHERE token=$1", [
        challenge,
      ]);
      const r = reply({ ok: true });
      cookie(r, sessionName, "", 0);
      cookie(r, challengeName, "", 0);
      return r;
    }
    if (b.action === "challenge") {
      const address = wallet(b.wallet);
      const key = random(),
        expires = new Date(Date.now() + 300000);
      const message = createSiweMessage({
        address,
        domain: new URL(origin).host,
        uri: origin + "/app/team",
        chainId: 97,
        nonce: random(),
        version: "1",
        issuedAt: new Date(),
        expirationTime: expires,
        statement:
          "Sign in to Underflow Teams on BSC testnet. This does not authorize payments.",
      });
      await transact(db, async (c) => {
        await c.query(
          "DELETE FROM underflow_team.challenges WHERE expires<=now() OR token=$1",
          [challenge],
        );
        await c.query(
          "DELETE FROM underflow_team.sessions WHERE expires<=now()",
        );
        await c.query("SELECT pg_advisory_xact_lock(97,1)");
        const r = await c.query(
          "SELECT count(*)::int AS n FROM underflow_team.challenges",
        );
        requireThat(r.rows[0].n < 1000, 429, "Please retry later.");
        await c.query(
          "INSERT INTO underflow_team.challenges(token,wallet,message,expires) VALUES($1,$2,$3,$4)",
          [tokenDigest("challenge", key), address, message, expires],
        );
      });
      const r = reply({ message });
      cookie(r, challengeName, key, 300);
      return r;
    }
    if (b.action === "verify") {
      requireThat(
        typeof b.signature === "string" &&
          /^0x(?:[0-9a-fA-F]{2}){0,3900}$/.test(b.signature),
        401,
        "Wallet signature required.",
      );
      const {
        rows: [row],
      } = await db.query(
        "DELETE FROM underflow_team.challenges WHERE token=$1 AND expires>now() RETURNING wallet,message,expires",
        [challenge],
      );
      requireThat(row, 401, "Sign-in challenge expired. Sign again.");
      const valid =
        b.signature.length === 132 &&
        (await verifyMessage({
          address: row.wallet,
          message: row.message,
          signature: b.signature as Hex,
        }).catch(() => false));
      const hash = hashMessage(row.message);
      requireThat(
        valid || (await validContract(row.wallet, hash, b.signature as Hex)),
        401,
        "Signature did not match a wallet on BSC testnet.",
      );
      requireThat(
        Date.parse(row.expires) > Date.now(),
        401,
        "Sign-in challenge expired.",
      );
      const key = random();
      await transact(db, async (c) => {
        await c.query("DELETE FROM underflow_team.sessions WHERE token=$1", [
          token,
        ]);
        await c.query(
          "INSERT INTO underflow_team.sessions(token,wallet,expires,message_hash,contract_signature) VALUES($1,$2,now()+interval '8 hours',$3,$4)",
          [
            tokenDigest("session", key),
            row.wallet,
            valid ? null : hash,
            valid ? null : b.signature,
          ],
        );
      });
      const r = reply({ wallet: row.wallet });
      cookie(r, sessionName, key, 28800);
      cookie(r, challengeName, "", 0);
      return r;
    }
    const response = await transact(db, async (c) => {
      const {
        rows: [session],
      } = await c.query(
        "SELECT wallet,message_hash,contract_signature FROM underflow_team.sessions WHERE token=$1 AND expires>now()",
        [token],
      );
      requireThat(
        session && session.wallet === wallet(b.wallet),
        401,
        "Sign in with the connected wallet.",
      );
      if (
        session.message_hash &&
        !(await validContract(
          session.wallet,
          session.message_hash,
          session.contract_signature,
        ))
      ) {
        await c.query("DELETE FROM underflow_team.sessions WHERE token=$1", [
          token,
        ]);
        return { invalidContract: true };
      }
      return team(c, session.wallet, b);
    });
    if ("invalidContract" in response)
      return reply(
        {
          error:
            "Smart wallet authorization changed or unavailable. Sign in again.",
        },
        401,
      );
    if (b.action === "receipt")
      await reconcile(db, String(b.org), String(b.id));
    if ("verification" in response && response.verification) {
      const { email, code } = response.verification;
      const accepted = await sendMail(email, code);
      if (!accepted) {
        await db.query(
          "DELETE FROM underflow_team.subscriptions WHERE org=$1 AND wallet=$2 AND code_hash=$3",
          [b.org, wallet(b.wallet), digest(code)],
        );
        return reply(
          {
            error: "Could not send the code. Check your address or try later.",
          },
          503,
        );
      }
      return reply({ id: b.org });
    }
    if (
      mailReady() &&
      typeof b.org === "string" &&
      typeof b.action === "string"
    ) {
      const org = b.org,
        actor = wallet(b.wallet),
        action = b.action;
      after(async () => {
        try {
          await notifyTeam(db, org, actor, action, b.target);
        } catch {
          console.warn("Team notification unavailable");
        }
      });
    }
    return reply(response);
  } catch (error) {
    if (error instanceof Problem)
      return reply({ error: error.message }, error.status);
    if (error instanceof SyntaxError)
      return reply({ error: "Invalid request." }, 400);
    if ((error as { code?: string }).code === "23505")
      return reply(
        { error: "That label, link or invitation already exists." },
        409,
      );
    return reply(
      { error: "Team service unavailable. Refresh and retry." },
      503,
    );
  }
}
