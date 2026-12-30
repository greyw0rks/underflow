import assert from "node:assert/strict";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
const origin = process.env.TEAM_ORIGIN;
assert(origin);
export function user() {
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
      Array.isArray(status) ? status.includes(res.status) : res.status,
      Array.isArray(status) ? true : status,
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
