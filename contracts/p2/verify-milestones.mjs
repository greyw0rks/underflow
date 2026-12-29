// Read-only. The values of confidential transfers are checked separately with participant permits.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createPublicClient,
  http,
  getAddress,
  parseAbi,
  parseEventLogs,
  decodeFunctionData,
} from "viem";
import { bscTestnet } from "viem/chains";
import { vaultAbi, vaultAddress as vault } from "../../sdk/vault.ts";
const evidence = JSON.parse(
  readFileSync(new URL("./milestone-validation.json", import.meta.url)),
);
const { tx, sponsor, recipient, reviewers, ids } = evidence;
const token = "0xbD875FBC6048461f703691793049Da082CeF9e78";
const abi = [
  ...vaultAbi,
  ...parseAbi([
    "event Vote(uint256 indexed id,address indexed reviewer,bool approve)",
    "event Settlement(uint256 indexed id,address indexed payee,bool refund,bytes32 moved)",
    "event ConfidentialTransfer(address indexed from,address indexed to,bytes32 indexed amount)",
    "function isOperator(address,address) view returns(bool)",
    "function setOperator(address,uint48)",
  ]),
];
const c = createPublicClient({
  chain: bscTestnet,
  transport: http(process.env.BSC_TESTNET_RPC_URL),
});
async function verify() {
  assert.equal(await c.getChainId(), 97);
  assert.equal(evidence.vault, vault);
  assert.equal(new Set([sponsor, recipient, ...reviewers]).size, 4);
  const view = (functionName, args = [], address = vault) =>
    c.readContract({ address, abi, functionName, args });
  assert.equal(await view("asset"), token);
  const records = {};
  async function check(label, from, method, to = vault) {
    const hash = tx[label];
    const [r, t] = await Promise.all([
      c.getTransactionReceipt({ hash }),
      c.getTransaction({ hash }),
    ]);
    assert.equal(r.status, "success");
    assert.equal(getAddress(r.from), from);
    assert.equal(getAddress(r.to), to);
    const block = await c.getBlock({ blockNumber: r.blockNumber });
    assert.equal(block.hash, r.blockHash);
    const call = decodeFunctionData({ abi, data: t.input });
    assert.equal(call.functionName, method);
    const event = (name, source = vault) => {
      const logs = parseEventLogs({
        abi,
        eventName: name,
        logs: r.logs,
      }).filter((l) => getAddress(l.address) === source);
      assert.equal(logs.length, 1);
      return logs[0].args;
    };
    records[label] = {
      hash,
      block: String(r.blockNumber),
      timestamp: Number(block.timestamp),
      gas: String(r.gasUsed),
    };
    return {
      event,
      args: call.args,
      time: block.timestamp,
      block: r.blockNumber,
    };
  }
  const start = await check("authorize", sponsor, "setOperator", token);
  const stop = await check("revoke", sponsor, "setOperator", token);
  assert.equal(start.args[0], vault);
  assert.deepEqual(stop.args, [vault, 0]);
  for (let i = 0; i < 2; i++) {
    const id = BigInt(ids[i]);
    const opened = await check("fund" + (i + 1), sponsor, "fund");
    assert(
      start.block < opened.block &&
        opened.block < stop.block &&
        opened.time < BigInt(start.args[1]),
    );
    const row = await view("awards", [id]);
    const terms = row[5];
    assert.deepEqual(row.slice(0, 2), [sponsor, recipient]);
    assert.equal(row[3], 2);
    assert.equal(row[4], i === 0 ? 2 : 0);
    assert.deepEqual(opened.args.slice(0, 5), [
      recipient,
      terms,
      row[2],
      reviewers,
      2,
    ]);
    assert.deepEqual(opened.event("Funded"), {
      id,
      sponsor,
      recipient,
      terms,
      reviewers,
    });
    const transfer = opened.event("ConfidentialTransfer", token);
    assert.equal(transfer.from, sponsor);
    assert.equal(transfer.to, vault);
    assert.equal(transfer.amount, row[6]);
    let previous = opened.block;
    for (const [j, reviewer] of reviewers.entries()) {
      assert.equal(await view("signer", [id, reviewer]), true);
      assert.equal(await view("voted", [id, reviewer]), i === 0);
      if (i === 0) {
        const vote = await check("vote" + (j + 1), reviewer, "vote");
        assert(vote.time < row[2] && vote.block > previous);
        previous = vote.block;
        assert.deepEqual(vote.args, [id, terms, true]);
        assert.deepEqual(vote.event("Vote"), { id, reviewer, approve: true });
      }
    }
    const payee = i === 0 ? recipient : sponsor;
    const paid = await check(i === 0 ? "claim" : "refund", payee, "claim");
    assert.deepEqual(paid.args, [id]);
    assert(paid.block > previous);
    if (i) assert(paid.time >= row[2]);
    const moved = paid.event("ConfidentialTransfer", token);
    assert.equal(moved.from, vault);
    assert.equal(moved.to, payee);
    assert.deepEqual(paid.event("Settlement"), {
      id,
      payee,
      refund: !!i,
      moved: moved.amount,
    });
  }
  console.log(JSON.stringify({ chain: 97, vault, ids, records }, null, 2));
}
verify().catch((e) => {
  console.error(
    "Milestone validation failed",
    e.name,
    e.code || "RPC",
    e.stack?.split("\n").find((s) => s.includes("verify-milestones.mjs")),
  );
  process.exitCode = 1;
});
