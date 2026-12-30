// Explicit opt-in. Creates one persistent, unfunded test team. Never log credentials or journal data.
import assert from "node:assert/strict";
import { user } from "./test-user.mjs";
import { teamClient } from "../../sdk/dist/team.js";
import { encryptAudit, decryptAudit } from "../../sdk/dist/audit.js";
const origin = process.env.TEAM_ORIGIN;
assert(
  origin === "http://127.0.0.1:3089" ||
    (origin === "https://underflow-g9jg.onrender.com" &&
      process.argv.includes("--create-test-team")),
);
const owner = user(),
  recipient = user();
await owner.login();
const { id: org } = await owner.call("create", {
  name: "API validation " + crypto.randomUUID().slice(0, 8),
});
const op = (action, fields = {}) => owner.call(action, { org, ...fields });
let request;
async function revoke() {
  const { keys } = await op("access");
  for (const { id } of keys) await op("revokeKey", { id });
}
try {
  await op("policy", { limit: "2", daily: "4", quorum: 1 });
  async function key(scope) {
    const { secret } = await op("issueKey", {
      scope,
      label: "Validation " + scope,
    });
    return teamClient(secret, origin);
  }
  const read = await key("read"),
    write = await key("propose");
  const draft = {
    csv: recipient.wallet + ",1.25",
    days: 1,
    periods: 1,
    program: "batch",
    start: 0,
  };
  const nonce = crypto.randomUUID();
  await assert.rejects(read.propose(draft, nonce), { status: 403 });
  const one = await write.propose(draft, nonce);
  assert.equal((await write.propose(draft, nonce)).id, one.id);
  await assert.rejects(
    write.propose({ ...draft, csv: recipient.wallet + ",1" }, nonce),
    { status: 409 },
  );
  assert.equal((await read.snapshot()).drafts.length, 0);
  request = (await op("importDraft", { id: one.id })).id;
  assert(request);
  const row = (await op("approvals")).rows.find((r) => r.id === request);
  assert(row && row.votes === 0);
  const snapshot = await read.snapshot();
  assert(snapshot.requests.some((r) => r.id === request));
  assert(!JSON.stringify(snapshot).includes(recipient.wallet));
  await op("cancelPlan", { id: request });
  request = undefined;
  await revoke();
  for (const client of [read, write])
    await assert.rejects(client.snapshot(), { status: 401 });
  console.log(
    "PASS scopes, idempotency, redaction, unapproved import, cancellation and revocation",
  );
  const { rows } = await op("exportAudit");
  assert(rows.some((r) => r.action === "cancelPlan"));
  assert(!JSON.stringify(rows).includes(recipient.wallet));
  assert(!JSON.stringify(rows).includes("1.25"));
  const password = crypto.randomUUID();
  const raw = await encryptAudit({ org, rows }, password);
  assert(!raw.includes(org));
  assert.deepEqual(await decryptAudit(raw, password), { org, rows });
  await assert.rejects(decryptAudit(raw, crypto.randomUUID()));
  await assert.rejects(
    decryptAudit(raw.slice(0, -12) + "AAAAAAAAAAAA", password),
  );
  console.log(
    "PASS encrypted journal recovery, wrong password and modified file",
  );
} finally {
  try {
    await revoke();
    if (request) await op("cancelPlan", { id: request });
    assert.equal((await op("access")).keys.length, 0);
    console.log("PASS no active keys");
  } finally {
    await owner.call("logout");
  }
}
