import { teamClient } from "../../sdk/team.ts";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const origin = "http://127.0.0.1:3089";
export async function accessTest({ o, a, v, e, op, x }) {
  assert.equal(process.env.TEAM_ORIGIN, origin);
  await op(a, "access", {}, 403);
  await op(v, "issueKey", { scope: "propose", label: "test" }, 403);
  await op(e, "startDomain", { domain: "studio.invalid" }, 403);
  await op(o, "startDomain", { domain: "https://example.org/" }, 400);
  await op(o, "startDomain", { domain: "STUDIO.invalid" });
  const { domain } = await op(o, "access");
  assert.equal(domain.domain, "studio.invalid");
  assert(!(await op(v, "read")).domain);
  writeFileSync(process.env.TEST_TXT, domain.proof + "x");
  await op(o, "checkDomain", {}, 409);
  writeFileSync(process.env.TEST_TXT, domain.proof);
  await op(o, "checkDomain");
  const badge = (await op(v, "read")).domain;
  assert.equal(badge.domain, domain.domain);
  assert(!badge.proof);
  await op(o, "checkDomain", {}, 409);
  await op(o, "issueKey", { scope: "release", label: "X" }, 400);
  const read = await op(o, "issueKey", { scope: "read", label: "Reports" });
  const write = await op(o, "issueKey", { scope: "propose", label: "Drafts" });
  const reader = teamClient(read.secret, origin),
    proposer = teamClient(write.secret, origin);
  const snapshot = await reader.snapshot();
  assert.equal(snapshot.verified.domain, "studio.invalid");
  assert(!JSON.stringify(snapshot).includes(x.wallet));
  const draft = {
    csv: x.wallet + ",1.25",
    program: "batch",
    start: 0,
    days: 1,
    periods: 1,
  };
  const nonce = "payroll-fixture-1001";
  await assert.rejects(reader.propose(draft, nonce), { status: 403 });
  await assert.rejects(
    proposer.propose({ ...draft, action: "release" }, nonce),
    { status: 400 },
  );
  await assert.rejects(
    proposer.propose({ ...draft, csv: x.wallet + ",100" }, nonce),
    { status: 409 },
  );
  const [one, two] = await Promise.all([
    proposer.propose(draft, nonce),
    proposer.propose(draft, nonce),
  ]);
  assert.equal(one.id, two.id);
  await assert.rejects(
    proposer.propose({ ...draft, csv: x.wallet + ",2" }, nonce),
    { status: 409 },
  );
  assert.deepEqual((await reader.snapshot()).drafts, []);
  const access = await op(o, "access");
  assert.equal(access.inbox.length, 1);
  assert(!JSON.stringify(access).includes(write.secret));
  assert(!(await op(a, "approvals")).rows.some((r) => r.id === one.id));
  await op(a, "importDraft", one, 403);
  const imported = await op(o, "importDraft", one);
  await op(o, "importDraft", one, 409);
  assert.equal((await proposer.snapshot()).drafts[0].request, imported.id);
  assert(
    (await op(a, "approvals")).rows.some(
      (r) => r.id === imported.id && r.votes === 0 && r.maker === o.wallet,
    ),
  );
  await op(o, "cancelPlan", imported);
  await proposer.propose(draft, "payroll-fixture-1002");
  await op(o, "revokeKey", {
    id: access.keys.find((k) => k.label === "Drafts").id,
  });
  assert.equal((await op(o, "access")).inbox.length, 0);
  await assert.rejects(proposer.snapshot(), { status: 401 });
  assert.equal((await fetch(origin + "/api/v1/team")).status, 401);
  assert.throws(() => teamClient(write.secret, "http://example.org"));
  console.log(
    "PASS DNS proof, role gates, API scopes, redaction, retry safety, owner-only import, key revocation",
  );
  return async () => {
    await assert.rejects(reader.snapshot(), { status: 401 });
    assert(!(await op(v, "read")).domain);
    assert.equal((await op(v, "access")).keys.length, 0);
    console.log(
      "PASS owner transfer resets developer keys and verified domain",
    );
  };
}
