import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getAddress,
  encodeEventTopics,
  parseAbi,
  decodeFunctionData,
} from "viem";
import { nextEscrow } from "../../src/lib/deployments.ts";
import { schedule } from "../../sdk/schedules.ts";
const stub =
  "export class WalletNotice extends Error{};export const session=()=>globalThis.fixture;export const confidential=()=>globalThis.fhe;";
const hooks = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.endsWith("/program.ts")) {
      if (id === "./wallet")
        return {
          shortCircuit: true,
          url: "data:text/javascript," + encodeURIComponent(stub),
        };
      if (id === "./atomicSupport") return next("./atomicSupport.ts", context);
      if (id === "./deployments") return next("./deployments.ts", context);
    }
    return next(id, context);
  },
});
const { submit, reconcileProgram, recoverBatchHash } =
  await import("../../src/lib/program.ts");
hooks.deregister();
test("atomic opening preparation, single option, balance, receipt order and terms guards", async () => {
  const user = "0x" + "12".repeat(20),
    hash = "0x" + "aa".repeat(32);
  const abi = parseAbi([
    "event Opened(uint256 indexed id,address indexed sender,address indexed owner)",
    "function open(address,uint64,uint64,uint8,bytes32,bytes) returns (uint256)",
  ]);
  const lines = ["22", "33"].map((recipient) => ({
    recipient: "0x" + recipient.repeat(20),
    amount: "1.5",
  }));
  const { openings } = schedule("batch", lines, 0, 1, 1, 100);
  const logs = lines.map(({ recipient }, i) => ({
    address: nextEscrow,
    data: "0x",
    topics: encodeEventTopics({
      abi,
      eventName: "Opened",
      args: { id: BigInt(i + 1), sender: user, owner: recipient },
    }),
  }));
  let funds = 3000000n,
    sent = [],
    seconds = 60n,
    atomic = true;
  globalThis.confirm = () => true;
  globalThis.document = { hidden: false };
  globalThis.fixture = {
    account: user,
    wallet: {
      request: async ({ method }) => {
        assert.equal(method, "wallet_getCapabilities");
        return { "0x61": { atomic: { status: "supported" } } };
      },
      getAddresses: async () => [user],
      sendCalls: async (x) => {
        sent.push(x);
        return { id: "batch" };
      },
      sendTransaction: async (x) => {
        sent.push(x);
        return hash;
      },
      getCallsStatus: async () => ({
        chainId: 97,
        atomic,
        status: "success",
        receipts: [{ transactionHash: hash }],
      }),
    },
    client: {
      getCode: async () => undefined,
      getChainId: async () => 97,
      getBlock: async () => ({ timestamp: 100n }),
      getTransactionReceipt: async () => ({
        status: "success",
        blockNumber: 42n,
        logs,
      }),
      readContract: async ({ functionName }) =>
        ({
          asset: getAddress("0xbD875FBC6048461f703691793049Da082CeF9e78"),
          isOperator: true,
          confidentialBalanceOf: hash,
          streams: [user, 100n, seconds, 0n, 0n, 0],
        })[functionName],
    },
  };
  globalThis.fhe = {
    generateTransportKeyPair: async () => ({}),
    signDecryptionPermit: async () => ({}),
    decryptValue: async () => ({ value: funds }),
    encryptValue: async () => ({ encryptedValue: hash, inputProof: "0xff" }),
  };
  await assert.rejects(
    submit(
      user,
      openings,
      () => true,
      async () => {
        throw Error("Limit reached");
      },
    ),
    /Limit reached/,
  );
  assert.equal(sent.length, 0);
  let releases = 0;
  const submission = await submit(
    user,
    openings,
    () => true,
    async () => {
      releases++;
    },
  );
  assert.equal(releases, 1);
  assert.equal(sent[0].forceAtomic, true);
  assert.equal(sent[0].experimental_fallback, false);
  assert.deepEqual(
    sent[0].calls.map((c) =>
      decodeFunctionData({ abi, data: c.data }).args.slice(0, 4),
    ),
    lines.map((l) => [l.recipient, 0n, 60n, 0]),
  );
  assert.deepEqual(
    (await reconcileProgram(user, openings, submission)).map((r) => r.id),
    ["5", "7"],
  );
  assert.equal(await recoverBatchHash(user, submission.ref), hash);
  await assert.rejects(recoverBatchHash(user, "two words"), /reference/);
  assert.equal(sent.length, 1);
  logs.reverse();
  await assert.rejects(
    reconcileProgram(user, openings, submission),
    /terms differ/,
  );
  logs.reverse();
  seconds = 120n;
  await assert.rejects(
    reconcileProgram(user, openings, submission),
    /terms differ/,
  );
  atomic = false;
  await assert.rejects(
    reconcileProgram(user, openings, submission),
    /unverified/,
  );
  funds--;
  await assert.rejects(
    submit(user, openings, () => true),
    /Insufficient/,
  );
  assert.equal(sent.length, 1);
  assert.equal(
    (await submit(user, openings.slice(0, 1), () => true)).kind,
    "single",
  );
  assert.equal(sent.length, 2);
});

import {
  atomicSupport,
  atomicState,
  deadline,
} from "../../src/lib/atomicSupport.ts";
test("batch capability uses chain 97 first and never assumes an upgrade", async () => {
  const global = { "0x0": { atomic: { status: "supported" } } };
  assert.equal(atomicState(global), "supported");
  for (const status of ["unsupported", "ready", "supported"]) {
    assert.equal(
      atomicState({ ...global, "0x61": { atomic: { status } } }),
      status,
    );
  }
  assert.equal(atomicState({ "0x38": global["0x0"] }), "unknown");
  assert.equal(atomicState({ "0x61": { atomic: true } }), "unknown");
  const address = "0x" + "11".repeat(20);
  const requests = [];
  const result = await atomicSupport(address, async (params) => {
    requests.push(params);
    if (params.length === 2) throw { code: -32602 };
    return global;
  });
  assert.equal(result.state, "supported");
  assert.deepEqual(requests, [[address, ["0x61"]], [address]]);
  for (const code of [4001, 4100, -32603, -32601]) {
    let count = 0;
    const outcome = await atomicSupport(address, async () => {
      count++;
      throw { code };
    });
    assert.equal(count, 1);
    assert.equal(outcome.state, code > 0 ? "unauthorized" : "unavailable");
  }
  await assert.rejects(
    deadline(new Promise(() => {}), 10),
    (e) => e.code === "timeout",
  );
});

import { compareTestnets, diagnostic } from "../../src/lib/atomicSupport.ts";
test("OKX control chain cannot authorize a BSC batch", async () => {
  const cap = { atomic: { status: "supported" } };
  const result = { "0xaa36a7": cap };
  assert.equal(atomicState(result), "unknown");
  assert.match(
    await compareTestnets(async () => result),
    /Chain 97 omitted.*Sepolia control · supported/,
  );
  assert.equal(diagnostic({ "0x61": {} }), "No atomic entry.");
  assert.equal(
    diagnostic({ "0x61": { atomic: true } }),
    "Unrecognized atomic status.",
  );
  assert.equal(diagnostic({ result: {} }), "Nonstandard capability keys.");
  assert.equal(diagnostic([]), "Unrecognized capability response.");
  assert.equal(
    (await atomicSupport("0x" + "11".repeat(20), async () => ({}))).detail,
    "Chain 97 omitted.",
  );
});

import { cliffVesting, stagedGrant } from "../../sdk/schedules.ts";
import { draftKey, seal, unseal } from "../../sdk/envelope.ts";
import { parseUnits } from "viem";
test("cliffs enforce locked schedules and preserve micro units", () => {
  const lines = [{ recipient: "0x" + "11".repeat(20), amount: "1.000003" }];
  const plan = cliffVesting(lines, 1000, 90, 25, 100);
  assert.deepEqual(
    plan.openings.map((r) => [r.start, r.seconds, r.amount, r.flags]),
    [
      [1000, 60, "0.25", 0],
      [1060, 90 * 86400, "0.750003", 0],
    ],
  );
  assert.equal(cliffVesting(lines, 1000, 90, 100, 100).openings.length, 1);
  for (const invalid of [0, 101, 1.5])
    assert.throws(() => cliffVesting(lines, 1000, 90, invalid, 100));
  assert.throws(() => cliffVesting(lines, 90, 90, 10, 100));
});
test("milestone releases conserve totals per recipient and reject ambiguous plans", () => {
  const lines = ["11", "22"].map((b) => ({
    recipient: "0x" + b.repeat(20),
    amount: "5.000001",
  }));
  const stages = [
    { name: "Design", percent: 40 },
    { name: "Launch", percent: 60 },
  ];
  const plan = stagedGrant(lines, stages, 7, 100);
  assert.equal(plan.openings.length, 4);
  assert.equal(
    plan.openings.reduce((n, r) => n + parseUnits(r.amount, 6), 0n),
    plan.total,
  );
  assert.deepEqual(
    plan.openings.map((r) => r.amount),
    ["2", "2", "3.000001", "3.000001"],
  );
  assert.throws(() =>
    stagedGrant(lines, [stages[0], { name: "design", percent: 60 }], 7, 100),
  );
  assert.throws(() =>
    stagedGrant(lines, [stages[0], { name: "Launch", percent: 59 }], 7, 100),
  );
  assert.throws(() =>
    stagedGrant([{ ...lines[0], amount: "0.000001" }], stages, 7, 100),
  );
});
test("Web Crypto draft round trip, fresh nonces, account isolation and backup integrity", async () => {
  const pass = "test fixture only",
    context = "97:wallet1:payroll",
    data = { pending: "0x" + "22".repeat(32), amount: "12345.67" };
  const key = await draftKey(pass);
  const raw = await seal(context, key, data);
  assert(!raw.includes(data.amount));
  assert.notEqual(raw, await seal(context, key, data));
  assert.deepEqual((await unseal(context, pass, raw)).value, data);
  await assert.rejects(unseal("97:wallet2:payroll", pass, raw));
  await assert.rejects(unseal(context, "another test passphrase", raw));
  await assert.rejects(
    unseal(context, pass, raw.slice(0, -9) + "AA" + raw.slice(-7)),
  );
  await assert.rejects(draftKey("short"));
});

import { settlementStatus } from "../../src/lib/live.ts";
import { alerts, classify } from "./payroll-monitor.mjs";
import { incident } from "../p1/incident.mjs";
test("cancellation separates earned withdrawals from actual, partial and retried refunds", () => {
  const status = (paid, returned, stopped = 150n) =>
    settlementStatus(101n, 101n, paid, returned, 100n, 100n, 0n, stopped, 250n);
  assert.match(status(50n, 0n), /outstanding.*recipient settled/);
  assert.match(status(0n, 20n), /partial refund.*recipient still owed/);
  assert.match(status(50n, 51n), /refund complete.*recipient settled/);
  assert.match(status(51n, 51n), /inconsistent/);
  assert.match(status(50n, 52n), /inconsistent/);
  assert.match(status(0n, 101n, 90n), /refund complete/);
  assert.equal(status(101n, 0n, 0n), "fully paid");
});
test("payroll alerts fail closed, deduplicate and leave health incidents alone", () => {
  const ok = {
    backup: false,
    overdue: false,
    expired: false,
    skipped: false,
    backlog: false,
    missed: 0,
    verified: 0,
    created: 1,
    failedTeams: 0,
    failures: 0,
  };
  assert.deepEqual(alerts(ok), []);
  assert.throws(() => alerts({}));
  assert.deepEqual(alerts({ standby: true }), ["standby"]);
  for (const k of [
    "overdue",
    "expired",
    "skipped",
    "backlog",
    "missed",
    "failedTeams",
    "failures",
  ])
    assert.deepEqual(
      alerts({ ...ok, [k]: typeof ok[k] === "boolean" ? true : 1 }),
      [k],
    );
  const idle = { ...ok, created: 0, overdue: true };
  for (const backup of [true, false]) {
    assert.deepEqual(classify({ ...idle, backup }), { recovered: true, failures: [] });
  }
  assert.throws(() => classify({ overdue: true }));
  assert.deepEqual(classify({ standby: true }).failures, ["standby"]);
  for (const key of ["expired", "skipped", "backlog", "missed", "failedTeams", "failures", "created", "verified"]) {
    const report = classify({ ...idle, [key]: typeof idle[key] === "boolean" ? true : 1 });
    assert.equal(report.recovered, false);
    assert.ok(report.failures.includes("overdue"));
  }
  const bot = { user: { login: "github-actions[bot]" }, number: 42 };
  const health = { ...bot, ...incident("failure", [], "run").fields };
  const issue = {
    ...bot,
    ...incident("failure", [health], "run", true).fields,
  };
  assert.equal(incident("failure", [issue], "run", true), null);
  assert.equal(incident("success", [health], "run", true), null);
  assert.equal(
    incident("success", [issue], "run", true).fields.state,
    "closed",
  );
});
