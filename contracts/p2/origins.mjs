// Exercise production host routing entirely on loopback with disposable PostgreSQL.
import assert from "node:assert/strict";
import http from "node:http";
import next from "next";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
assert.match(
  process.env.TEAM_DATABASE_URL,
  /^postgresql:\/\/underflow_team_app@localhost\/postgres\?host=/,
);
const origins = [
  "https://underflow-g9jg.onrender.com",
  "https://underflow.questn.uno",
];
process.env.TEAM_ORIGIN = origins[0];
const app = next({ dev: false, hostname: "127.0.0.1" });
await app.prepare();
const server = http.createServer(app.getRequestHandler());
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const account = privateKeyToAccount(generatePrivateKey());
const jars = [new Map(), new Map()];
async function call(
  i,
  action,
  status,
  { source = origins[i], jar = jars[i], signature, headers = {} } = {},
) {
  const result = await new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: server.address().port,
        path: "/api/team",
        method: "POST",
        headers: {
          host: new URL(origins[0]).host,
          ...(i === 1
            ? {
                "x-forwarded-host": new URL(origins[1]).host,
                "x-forwarded-proto": "https",
              }
            : {}),
          ...headers,
          ...(source ? { origin: source } : {}),
          "content-type": "application/json",
          cookie: [...jar].map(([k, v]) => k + "=" + v).join("; "),
        },
      },
      resolve,
    );
    req.on("error", reject);
    req.end(JSON.stringify({ action, wallet: account.address, signature }));
  });
  let body = "";
  for await (const part of result) body += part;
  assert.equal(
    result.statusCode,
    status,
    action + " returned " + result.statusCode,
  );
  for (const cookie of result.headers["set-cookie"] || []) {
    assert(
      /; Secure/i.test(cookie) &&
        /; HttpOnly/i.test(cookie) &&
        /; SameSite=Strict/i.test(cookie) &&
        /; Path=\/(;|$)/i.test(cookie) &&
        !/; Domain=/i.test(cookie),
      "Expected secure host-only cookie",
    );
    const [k, v] = cookie.split(";")[0].split("=");
    assert(k.startsWith("__Host-"));
    if (v) jar.set(k, v);
    else jar.delete(k);
  }
  return JSON.parse(body);
}
try {
  await call(0, "list", 403, { source: origins[1] });
  await call(1, "list", 401, { headers: { host: new URL(origins[1]).host } });
  for (const headers of [
    { "x-forwarded-host": "other.invalid" },
    { "x-forwarded-host": "underflow.questn.uno, other.invalid" },
    { "x-forwarded-proto": "http" },
    { host: "other.invalid" },
  ])
    await call(1, "list", 403, { headers });
  for (const [i, origin] of origins.entries()) {
    const other = 1 - i;
    for (const source of [
      origins[other],
      origin.replace("https:", "http:"),
      origin + ".invalid",
      origin + ":444",
      null,
    ])
      await call(i, "list", 403, { source });
    const { message } = await call(i, "challenge", 200);
    assert(message.startsWith(new URL(origin).host + " wants you to sign in"));
    assert(
      message.includes("\nURI: " + origin + "/app/team\n") &&
        message.includes("\nChain ID: 97\n"),
    );
    const signature = await account.signMessage({ message });
    await call(other, "verify", 401, { jar: new Map(jars[i]), signature });
    assert.equal(
      (await call(i, "verify", 200, { signature })).wallet,
      account.address,
    );
    await call(i, "list", 200);
    await call(other, "list", 401, { jar: new Map(jars[i]) });
    console.log("PASS local origin binding", origin);
  }
  await call(0, "logout", 200);
  await call(0, "list", 401);
  await call(1, "list", 200);
  await call(1, "logout", 200);
  console.log("PASS independent logout for the same disposable account");
} finally {
  server.close();
  await app.close();
}
