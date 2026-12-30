import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { parseAbi, encodeEventTopics } from "viem";
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (
      [
        "./deployments",
        "./teamReport",
        "./teamPlan",
        "../../sdk/vault",
        "../../sdk/index",
        "../../sdk/schedules",
      ].includes(id)
    )
      return next(id + ".ts", ctx);
    return next(id, ctx);
  },
});
const { inspect } = await import("../../src/lib/execution.ts");
const { nextEscrow } = await import("../../src/lib/deployments.ts");
hooks.deregister();
const tx = "0x" + "23".repeat(32),
  maker = "0x" + "11".repeat(20),
  recipient = "0x" + "22".repeat(20);
const entry = {
  maker,
  tx,
  created: new Date(100000),
  released: new Date(101000),
  draft: {
    program: "grants",
    start: 120,
    days: 7,
    periods: 1,
    csv: recipient + ",1.23",
  },
};
const abi = parseAbi([
  "event Opened(uint256 indexed id,address indexed sender,address indexed owner)",
]);
const log = {
  address: nextEscrow,
  data: "0x",
  topics: encodeEventTopics({
    abi,
    eventName: "Opened",
    args: { id: 1n, sender: maker, owner: recipient },
  }),
};
const receipt = {
  transactionHash: tx,
  from: maker,
  blockHash: tx,
  blockNumber: 50n,
  status: "success",
  logs: [log],
};
const rpc = {
  getChainId: async () => 97,
  getBlock: async () => ({ timestamp: 102n, hash: tx }),
  getTransactionReceipt: async () => receipt,
  getBlockNumber: async () => 52n,
  readContract: async () => [maker, 120n, 604800n, 0n, 0n, 0],
};
assert.deepEqual(await inspect(entry, rpc), {
  status: "opened",
  streams: ["5"],
});
for (const change of [
  { logs: [] },
  { logs: [log, log] },
  { logs: [{ ...log, address: maker }] },
]) {
  assert.equal(
    (
      await inspect(entry, {
        ...rpc,
        getTransactionReceipt: async () => ({ ...receipt, ...change }),
      })
    ).status,
    "mismatch",
  );
}
assert.equal(
  (await inspect({ ...entry, released: new Date(107000) }, rpc)).status,
  "mismatch",
);
assert.equal(
  (
    await inspect(entry, {
      ...rpc,
      readContract: async () => [maker, 120n, 604801n, 0n, 0n, 0],
    })
  ).status,
  "mismatch",
);
assert.equal(
  (
    await inspect(entry, {
      ...rpc,
      getTransactionReceipt: async () => ({ ...receipt, status: "reverted" }),
    })
  ).status,
  "reverted",
);
for (const change of [
  { getChainId: async () => 56 },
  { getBlockNumber: async () => 51n },
  { getBlock: async () => ({ hash: "other" }) },
])
  await assert.rejects(inspect(entry, { ...rpc, ...change }));
console.log(
  "PASS historical receipt, confirmations, fork, chain, event count, origin, time, terms and revert",
);
if (process.argv.includes("--live")) {
  const historical = {
    ...entry,
    maker: "0xA4411eB5F29Cf7B9C0Ec8aAeFfb2F4076095b303",
    tx: "0x7adb035833e0087cde8f5ea8ed319f1c8f52d130c55661b8b5e9e6073dbf2edf",
    draft: {
      program: "batch",
      days: 1,
      periods: 1,
      start: 0,
      csv: "0x46b60A6CCb69C20d01628FC1831058318a8B3c24,1\n0xfD00768361c2049EdD40fF587967f3980E76BA4C,1",
    },
  };
  const actual = await inspect(historical).catch((e) => {
    console.error(e.name, e.shortMessage?.slice(0, 60));
    return null;
  });
  assert.deepEqual(actual, { status: "opened", streams: ["7", "9"] });
  console.log(
    "PASS read-only live BSC testnet batch #7/#9 · public terms only",
  );
}
