import type { Pool } from "pg";
import { getAddress } from "viem";
export function mailReady() {
  return Boolean(
    process.env.RESEND_API_KEY &&
    process.env.RESEND_FROM &&
    process.env.TEAM_ORIGIN,
  );
}
export async function sendMail(to: string, code?: string) {
  if (!mailReady()) return false;
  const origin = process.env.TEAM_ORIGIN;
  const mock =
    origin === "http://127.0.0.1:3089" &&
    process.env.RESEND_API_KEY === "test-fixture";
  const endpoint = mock
    ? "http://127.0.0.1:3091/emails"
    : "https://api.resend.com/emails";
  const text = code
    ? "Enter this verification code in Underflow Teams within ten minutes to enable notifications:\n\n" +
      code +
      "\n\nIf you did not request this, ignore this message. Never share this code."
    : "New activity is available in Underflow Teams. Sign in to review it. To unsubscribe, open Notifications and turn email off.\n\n" +
      origin +
      "/app/team";
  try {
    const r = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM,
        to: [to],
        subject: code
          ? "Verify Underflow email notifications"
          : "Underflow team update",
        text,
      }),
      signal: AbortSignal.timeout(7000),
    });
    return r.ok;
  } catch {
    return false;
  }
}
export async function notifyTeam(
  db: Pool,
  org: string,
  actor: string,
  action: string,
  target?: unknown,
) {
  if (
    !mailReady() ||
    ![
      "contact",
      "forget",
      "link",
      "unlink",
      "transfer",
      "rename",
      "role",
    ].includes(action)
  )
    return;
  const { rows } = await db.query(
    `UPDATE underflow_team.subscriptions SET last_sent=now()
 WHERE org=$1 AND wallet<>$2 AND verified_at IS NOT NULL AND ($3::text IS NULL OR wallet=$3)
 AND (last_sent IS NULL OR last_sent<now()-interval '15 minutes')
 RETURNING email,wallet`,
    [org, actor, action === "role" ? getAddress(String(target)) : null],
  );
  for (const row of rows) {
    if (!(await sendMail(row.email))) {
      console.warn("Underflow email delivery failed");
      await db.query(
        "UPDATE underflow_team.subscriptions SET last_sent=NULL WHERE org=$1 AND wallet=$2 AND email=$3",
        [org, row.wallet, row.email],
      );
    }
  }
}
