import assert from "node:assert/strict";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
const origin = process.env.TEAM_ORIGIN;
assert(origin);
function user() {
  const account = privateKeyToAccount(generatePrivateKey()),
    wallet = account.address;
  const jar = new Map();
  async function call(action, fields = {}, status = 200, source = origin) {
    const res = await fetch(origin + "/api/team", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: source,
        cookie: Array.from(jar, ([k, v]) => k + "=" + v).join("; "),
      },
      body: JSON.stringify({ action, wallet, ...fields }),
    });
    const data = await res.json();
    assert.equal(
      res.status,
      status,
      action +
        " expected " +
        status +
        " got " +
        res.status +
        " " +
        (data.error || ""),
    );
    for (const c of res.headers.getSetCookie()) {
      assert.match(c, /httponly/i);
      assert.match(c, /samesite=strict/i);
      if (origin.startsWith("https")) assert.match(c, /; secure/i);
      const [k, v] = c.split(";")[0].split("=");
      jar.set(k, v);
    }
    return data;
  }
  async function login() {
    const { message } = await call("challenge");
    assert(
      message.includes(new URL(origin).host) &&
        message.includes("Chain ID: 97"),
    );
    const challenge = new Map(jar);
    const signature = await account.signMessage({ message });
    assert.equal((await call("verify", { signature })).wallet, wallet);
    const saved = new Map(jar);
    challenge.forEach((v, k) => jar.set(k, v));
    await call("verify", { signature }, 401);
    saved.forEach((v, k) => jar.set(k, v));
    await call("list");
  }
  return { account, call, wallet, login, jar };
}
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
await op(v, "link", { stream: "1" }, 403);
if (process.env.BSC_TESTNET_RPC_URL === "http://127.0.0.1:3090") {
  const { createServer } = await import("node:http");
  const rpc = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const { method, id, params } = JSON.parse(raw);
    const result =
      method === "eth_chainId"
        ? "0x61"
        : method === "eth_call" &&
            params[0].to.toLowerCase() ===
              "0x49fc14e6c905dad517d6eb770e14b7e316410b92" &&
            params[0].data.endsWith("1".padStart(64, "0"))
          ? "0x" + e.wallet.slice(2).padStart(64, "0") + "0".repeat(64 * 7)
          : null;
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ id, result, jsonrpc: "2.0" }));
  });
  await new Promise((resolve) => rpc.listen(3090, "127.0.0.1", resolve));
  try {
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
await op(v, "rename", { name: "New" });
await op(o, "leave");
await op(o, "read", {}, 403);
assert.equal((await op(v, "read")).members.length, 2);
await v.call("logout");
await op(v, "read", {}, 401);
console.log(
  "PASS team lifecycle, access isolation, revocation, transfer, invitation cleanup",
);
