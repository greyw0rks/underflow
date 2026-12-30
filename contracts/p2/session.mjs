import assert from "node:assert/strict";
import { user } from "./test-user.mjs";
const origin = process.env.TEAM_ORIGIN;
const [o, a, e, v, x] = Array.from({ length: 5 }, user);
await o.call("list", {}, 403, "https://example.org");
await o.call("list", {}, 401);
const { message } = await o.call("challenge");
await o.call(
  "verify",
  { signature: await x.account.signMessage({ message }) },
  401,
);
await o.login();
await o.call("list", { wallet: x.wallet }, 401);
if (process.argv.includes("--smoke")) {
  const saved = new Map(o.jar);
  await o.call("logout");
  saved.forEach((v, k) => o.jar.set(k, v));
  await o.call("list", {}, 401);
  console.log(
    "PASS signed session, wrong signer, origin, replay, wallet binding and logout",
  );
  process.exit(0);
}
assert.equal(origin, "http://127.0.0.1:3089");
for (const u of [a, e, v, x]) await u.login();
const { id: org } = await o.call("create", { name: "Studio" });
const op = (u, action, fields = {}, status) =>
  u.call(action, { org, ...fields }, status);
await op(x, "read", {}, 403);
await op(o, "leave", {}, 403);
for (const [u, role] of [
  [a, "admin"],
  [v, "viewer"],
  [e, "editor"],
]) {
  await op(o, "invite", { target: u.wallet, role });
  await op(x, "accept", {}, 403);
  await op(u, "accept");
  assert.equal((await op(u, "read")).role, role);
}
assert.equal((await op(v, "read")).events.length, 0);
if (process.env.RESEND_API_KEY === "test-fixture") {
  const { createServer } = await import("node:http");
  const messages = [];
  const mail = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    messages.push(JSON.parse(raw));
    res.writeHead(200, { "content-type": "application/json" });
    res.end("{}");
  });
  await new Promise((resolve) => mail.listen(3091, "127.0.0.1", resolve));
  try {
    const email = "member@example.invalid";
    await op(x, "subscribe", { email }, 403);
    await op(v, "subscribe", { email });
    assert.equal((await op(v, "read")).emailStatus, "pending");
    const code = messages[0].text.match(/[0-9a-f]{24}/)[0];
    await op(a, "verifyEmail", { code }, 400);
    await op(v, "verifyEmail", { code: "0".repeat(24) }, 400);
    await op(v, "verifyEmail", { code });
    await op(v, "verifyEmail", { code }, 400);
    assert.equal((await op(v, "read")).emailStatus, "enabled");
    assert.equal((await op(a, "read")).emailStatus, "off");
    assert(!JSON.stringify(await op(o, "read")).includes(email));
    await op(o, "rename", { name: "Private studio" });
    for (let i = 0; i < 40 && messages.length < 2; i++)
      await new Promise((r) => setTimeout(r, 100));
    assert.equal(messages.length, 2);
    assert(
      !JSON.stringify(messages[1]).includes("Private studio") &&
        !messages[1].text.includes(o.wallet),
    );
    await op(v, "unsubscribe");
    assert.equal((await op(v, "read")).emailStatus, "off");
    console.log(
      "PASS isolated Resend verification, replay protection, private notification and opt-out",
    );
  } finally {
    mail.close();
  }
}
const contact = { target: x.wallet, label: "Designer" };
await op(v, "contact", contact, 403);
await op(x, "contacts", {}, 403);
await op(e, "contact", contact);
await op(o, "contact", { target: o.wallet, label: "designer" }, 409);
assert.deepEqual((await op(v, "contacts")).contacts, [
  { wallet: x.wallet, label: "Designer" },
]);
const inbox = (await op(v, "read")).notifications;
assert(inbox[0].unread && inbox[0].action === "contact");
assert(
  !(await op(e, "read")).notifications.some((n) => n.action === "contact"),
);
await op(v, "seen", { seq: inbox[0].seq });
assert.equal((await op(v, "read")).notifications[0].unread, false);
assert.equal((await op(a, "read")).notifications[0].unread, true);
await op(e, "contact", { ...contact, label: "Art" });
await op(v, "forget", contact, 403);
await op(o, "forget", contact);
assert.equal((await op(v, "contacts")).contacts.length, 0);
assert.equal((await op(v, "read")).notifications[0].unread, true);
console.log(
  "PASS contacts, editor rights, private read cursors and notifications",
);
// Exercise the public team API with separate signed sessions.
{
  const filters = { days: 30, scope: "all" };
  for (const action of ["report", "reportAmounts", "exportReport"]) {
    for (const u of [v, e, x]) await op(u, action, filters, 403);
    await op(a, action, { ...filters, days: 365 }, 400);
    await op(o, action, { ...filters, scope: "invalid" }, 400);
  }
  assert.deepEqual((await op(o, "report", filters)).rows, []);
  assert.equal((await op(a, "reportAmounts", filters)).cap, null);
  const policy = { limit: "8.5", daily: "10", quorum: 2 };
  const draft = {
    csv: x.wallet + ",6.123456",
    program: "batch",
    start: 0,
    days: 1,
    periods: 1,
  };
  const propose = (user = e, revision = 1) =>
    op(user, "propose", { draft, revision });
  await op(v, "approvals", {}, 403);
  await op(e, "exportAudit", {}, 403);
  await op(x, "audit", {}, 403);
  await op(a, "policy", policy, 403);
  await op(o, "policy", { ...policy, daily: "1" }, 400);
  await op(o, "policy", policy);
  const { automation } = await import("./automation-test.mjs");
  await automation({ op, o, e, a, v, org, draft });
  await op(
    e,
    "propose",
    { draft: { ...draft, csv: x.wallet + ",8.500001" }, revision: 1 },
    409,
  );
  await op(
    e,
    "propose",
    { draft: { ...draft, csv: x.wallet + ",1.0000001" }, revision: 1 },
    400,
  );
  const own = await propose(o);
  await op(o, "approve", own, 403);
  await op(e, "review", own, 403);
  await op(o, "cancelPlan", own);
  const one = await propose(),
    two = await propose();
  const detail = async (row) => ({
    id: row.id,
    fingerprint: (await op(a, "review", row)).fingerprint,
  });
  const first = await detail(one),
    second = await detail(two);
  await op(v, "review", first, 403);
  await op(e, "approve", first, 403);
  await op(a, "approve", { ...first, fingerprint: "changed" }, 409);
  await op(o, "approve", first);
  await op(o, "approve", first, 409);
  await op(e, "release", first, 409);
  await op(a, "approve", first);
  await op(a, "release", first, 403);
  await op(e, "release", { ...first, fingerprint: "changed" }, 409);
  await op(o, "approve", second);
  await op(a, "approve", second);
  const results = await Promise.all(
    [first, second].map((row) => op(e, "release", row, [200, 409])),
  );
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal((await op(a, "approvals")).spent, "6123456");
  for (const row of [first, second]) await op(e, "release", row, 409);
  const match = (await op(e, "history")).rows.find(
    (r) => r.status === "authorized",
  );
  assert(match);
  const ticket = { id: match.id, tx: "0x" + "11".repeat(32) };
  await op(v, "receipt", ticket, 403);
  await op(a, "reviewFunding", ticket, 403);
  await op(e, "receipt", { ...ticket, tx: "0x0" }, 400);
  await op(e, "receipt", ticket);
  assert.equal(
    (await op(a, "history")).rows.find((r) => r.id === ticket.id).status,
    "pending",
  );
  const report = await op(a, "exportReport", filters);
  assert.equal(report.skipped, 1);
  assert.equal(report.active, 0);
  assert.equal(report.rows.find((r) => r.status === "pending").count, 1);
  assert.equal(report.rows.find((r) => r.status === "approved").count, 1);
  assert(!JSON.stringify(report).includes("6123456"));
  assert(!JSON.stringify(report).includes("0x"));
  const payroll = await op(o, "report", { days: 7, scope: "payroll" });
  assert.equal(
    payroll.rows.reduce((n, r) => n + r.count, 0),
    2,
  );
  assert(
    payroll.rows.every(
      (r) => r.status === "cancelled" && r.category === "Scheduled payroll",
    ),
  );
  const amounts = await op(a, "reportAmounts", { days: 90, scope: "all" });
  assert.equal(amounts.authorized, "6123456");
  assert.equal(amounts.today, "6123456");
  assert.equal(amounts.cap, "10000000");
  assert.equal(
    (await op(a, "reportAmounts", { ...filters, scope: "payroll" })).authorized,
    "0",
  );
  const stale = await propose();
  await op(o, "policy", { ...policy, quorum: 1 });
  await op(a, "review", stale, 409);
  const denied = await propose(e, 2);
  await op(a, "reject", denied);
  await op(e, "release", denied, 409);
  const removed = await detail(await propose(e, 2));
  await op(a, "approve", removed);
  await op(o, "role", { target: a.wallet, role: "viewer" });
  await op(a, "exportAudit", {}, 403);
  await op(a, "reportAmounts", filters, 403);
  await op(o, "role", { target: a.wallet, role: "admin" });
  await op(e, "release", removed, 409);
  await op(o, "policy", { ...policy, treasury: true, quorum: 1 }, 400);
  await op(o, "policy", { ...policy, treasury: true, daily: "30" });
  const locked = await detail(await propose(e, 3));
  await op(o, "approve", locked);
  await op(e, "reserve", locked, 409);
  await op(a, "approve", locked);
  await op(e, "release", locked, 403);
  await op(e, "reserve", locked);
  await op(e, "reserve", locked, 409);
  await op(v, "reviewReserve", locked, 403);
  assert.deepEqual(
    (await op(a, "reviewReserve", locked)).signers.sort(),
    [o.wallet, a.wallet].sort(),
  );
  await op(e, "receipt", { id: locked.id, tx: ticket.tx }, 403);
  assert.equal(
    (await op(e, "history")).rows.find((r) => r.id === locked.id).status,
    "treasury",
  );
  console.log(
    "PASS treasury policy, direct route rejection, reviewers and replay",
  );
  const updated = await op(o, "report", filters);
  assert(updated.rows.some((r) => r.status === "treasury"));
  assert(updated.rows.some((r) => r.status === "superseded"));
  const exportRows = await op(a, "exportAudit");
  for (const action of ["exportReport", "reportAmounts", "report"])
    assert(exportRows.rows.some((r) => r.action === action));
  console.log(
    "PASS reporting access, redaction, exact totals, payroll filters, skipped periods, revocation and audit",
  );
  assert(!JSON.stringify(exportRows).includes("6.123456"));
  assert(!JSON.stringify(exportRows).includes("6123456"));
  assert.equal(exportRows.rows.filter((r) => r.action === "release").length, 1);
  assert.equal((await op(o, "audit")).rows[0].action, "exportAudit");
  const more = await op(o, "audit", { before: exportRows.rows[0].seq });
  assert(
    more.rows.every((r) => BigInt(r.seq) < BigInt(exportRows.rows[0].seq)),
  );
  console.log(
    "PASS independent approvals, daily race, release replay, policy and role invalidation, redacted audit access",
  );
}
await op(v, "link", { stream: "1" }, 403);
if (process.env.BSC_TESTNET_RPC_URL === "http://127.0.0.1:3090") {
  const { createServer } = await import("node:http");
  const rpc = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const payload = JSON.parse(raw);
    const one = ({ method, id, params }) => {
      if (
        method === "eth_call" &&
        params[0].to.toLowerCase() ===
          "0x8e3fd986e297e10ecb47180da570a6490f581c36"
      )
        return {
          id,
          jsonrpc: "2.0",
          result:
            "0x" + e.wallet.slice(2).padStart(64, "0") + "0".repeat(64 * 7),
        };
      const result =
        method === "eth_chainId"
          ? "0x61"
          : method === "eth_call" &&
              params[0].to.toLowerCase() ===
                "0x49fc14e6c905dad517d6eb770e14b7e316410b92" &&
              params[0].data.endsWith("1".padStart(64, "0"))
            ? "0x" + e.wallet.slice(2).padStart(64, "0") + "0".repeat(64 * 7)
            : null;
      return { id, result, jsonrpc: "2.0" };
    };
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify(Array.isArray(payload) ? payload.map(one) : one(payload)),
    );
  });
  await new Promise((resolve) => rpc.listen(3090, "127.0.0.1", resolve));
  try {
    const link = { award: "1", label: "Design grant" };
    await op(a, "linkAward", link, 403);
    await op(e, "linkAward", link);
    await op(e, "linkAward", link, 409);
    assert.equal((await op(a, "history")).grants[0].label, link.label);
    console.log(
      "PASS sponsor-only grant linking, duplicate rejection and team history",
    );
    await op(o, "link", { stream: "5" }, 403);
    await op(e, "link", { stream: "5" });
    assert.deepEqual((await op(v, "read")).streams, [
      { stream: "5", sender: e.wallet },
    ]);
    await op(v, "unlink", { stream: "5" }, 403);
    await op(e, "unlink", { stream: "5" });
  } finally {
    rpc.close();
  }
}
const { accessTest } = await import("./access-test.mjs");
const afterTransfer = await accessTest({ o, a, v, e, op, x });
await op(e, "invite", { target: x.wallet, role: "viewer" }, 403);
await op(a, "role", { target: e.wallet, role: "admin" }, 403);
await op(a, "remove", { target: o.wallet }, 403);
await op(a, "invite", { target: x.wallet, role: "editor" });
await op(o, "role", { target: a.wallet, role: "viewer" });
await op(x, "accept", {}, 403);
await op(a, "remove", { target: e.wallet }, 403);
await op(o, "remove", { target: e.wallet });
await op(e, "read", {}, 403);
await op(o, "transfer", { target: v.wallet });
await op(o, "rename", { name: "No" }, 403);
await afterTransfer();
await op(v, "rename", { name: "New" });
await op(o, "leave");
await op(o, "read", {}, 403);
assert.equal((await op(v, "read")).members.length, 2);
await v.call("logout");
await op(v, "read", {}, 401);
console.log(
  "PASS team lifecycle, access isolation, revocation, transfer, invitation cleanup",
);
