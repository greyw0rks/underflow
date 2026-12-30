// Read only. Receipts and handles prove public routing. Private balances require wallet permits.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createPublicClient,
  http,
  getAddress,
  parseAbi,
  parseEventLogs,
  decodeFunctionData,
  keccak256,
  encodeAbiParameters,
  formatEther,
} from "viem";
import { bscTestnet } from "viem/chains";
const read = (name) =>
  JSON.parse(
    readFileSync(new URL("./treasury-" + name + ".json", import.meta.url)),
  );
const { address: vault, token } = read("deployment");
const payroll = process.argv.includes("--payroll");
const evidence = read(payroll ? "payroll" : "validation");
const { sponsor, recipient, reviewers, keys, tx } = evidence;
const standard = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";
const abi = parseAbi([
  "function asset() view returns(address)",
  "function runs(bytes32) view returns(address,address,address,uint64,uint64,uint64,uint8,uint8)",
  "function lines(bytes32,uint8) view returns(address,bytes32,bytes32)",
  "function reserve(bytes32,address,address,uint64,uint64,uint64,(address recipient,bytes32 input,bytes proof)[]) returns(bytes32)",
  "function vote(bytes32,bool)",
  "function claim(bytes32,uint8)",
  "function isOperator(address,address) view returns(bool)",
  "function setOperator(address,uint48)",
  "function mint(address,uint256)",
  "function approve(address,uint256)",
  "function wrap(address,uint256)",
  "function allowance(address,address) view returns(uint256)",
  "event Reserved(bytes32 indexed key,address indexed maker,bytes32 ref)",
  "event Vote(bytes32 indexed key,address indexed reviewer,bool yes)",
  "event Activated(bytes32 indexed key,uint64 start)",
  "event Settlement(bytes32 indexed key,uint8 indexed index,address indexed payee,bool refund,bytes32 moved)",
  "event ConfidentialTransfer(address indexed from,address indexed to,bytes32 indexed amount)",
]);
const client = createPublicClient({
  chain: bscTestnet,
  transport: http(process.env.BSC_TESTNET_RPC_URL, {
    timeout: 20000,
    retryCount: 2,
  }),
});
async function verify() {
  assert.equal(await client.getChainId(), 97);
  assert.equal(evidence.chain, 97);
  assert.equal(vault, evidence.vault);
  const recipients = payroll ? evidence.recipients : [recipient];
  assert.equal(recipients.length, payroll ? 2 : 1);
  assert.equal(
    new Set([sponsor, ...recipients, ...reviewers].map((a) => getAddress(a)))
      .size,
    3 + recipients.length,
  );
  assert.equal(reviewers.length, 2);
  assert.equal(new Set(keys).size, payroll ? 1 : 2);
  const view = (functionName, args = [], address = vault, blockNumber) =>
    client.readContract({ address, abi, functionName, args, blockNumber });
  assert.equal(await view("asset"), token);
  const head = await client.getBlockNumber();
  const records = {};
  let cost = 0n;
  const unique = new Set();
  async function check(label, from, method, to = vault) {
    const hash = tx[label];
    assert(!unique.has(hash));
    unique.add(hash);
    const [r, t] = await Promise.all([
      client.getTransactionReceipt({ hash }),
      client.getTransaction({ hash }),
    ]);
    const block = await client.getBlock({ blockNumber: r.blockNumber });
    assert.equal(r.blockHash, block.hash);
    assert.equal(t.blockHash, block.hash);
    assert(head >= r.blockNumber + 2n);
    assert.equal(r.status, "success");
    assert.equal(getAddress(r.from), from);
    assert.equal(getAddress(r.to), to);
    const call = method ? decodeFunctionData({ abi, data: t.input }) : null;
    if (method) {
      assert.equal(call.functionName, method);
      assert.equal(t.value, 0n);
    } else assert.equal(t.input, "0x");
    const events = (eventName, source = vault) =>
      parseEventLogs({ abi, eventName, logs: r.logs }).filter(
        (l) => getAddress(l.address) === source,
      );
    const event = (name, source) => {
      const logs = events(name, source);
      assert.equal(logs.length, 1);
      return logs[0].args;
    };
    const fee = r.gasUsed * r.effectiveGasPrice;
    cost += fee;
    records[label] = {
      hash,
      block: String(r.blockNumber),
      timestamp: Number(block.timestamp),
      gas: String(r.gasUsed),
      cost: formatEther(fee),
    };
    return {
      args: call?.args,
      block: r.blockNumber,
      time: block.timestamp,
      fee,
      event,
      events,
      value: t.value,
    };
  }
  if (payroll) {
    await verifyPayroll({ view, check, recipients });
    assert.equal(unique.size, Object.keys(tx).length);
    assert.equal(await view("isOperator", [sponsor, vault], token), false);
    console.log(
      JSON.stringify(
        {
          chain: 97,
          vault,
          sponsor,
          recipients,
          reviewers,
          keys,
          records,
          costTBNB: formatEther(cost),
        },
        null,
        2,
      ),
    );
    return;
  }
  const mint = await check("mint", sponsor, "mint", standard);
  const approval = await check("approve", sponsor, "approve", standard);
  const wrapped = await check("wrap", sponsor, "wrap", token);
  assert.deepEqual(mint.args, [sponsor, 20000n]);
  assert.deepEqual(approval.args, [token, 20000n]);
  assert.deepEqual(wrapped.args, [sponsor, 20000n]);
  const topup = await check("gas", reviewers[0], null, reviewers[1]);
  const returned = await check("returnGas", reviewers[1], null, reviewers[0]);
  const begin = await check("authorize", sponsor, "setOperator", token);
  const stop = await check("revoke", sponsor, "setOperator", token);
  assert(
    mint.block < approval.block &&
      approval.block < wrapped.block &&
      wrapped.block < begin.block,
  );
  assert.equal(begin.args[0], vault);
  assert.deepEqual(stop.args, [vault, 0]);
  const inputs = new Set();
  for (const [i, key] of keys.entries()) {
    const run = await view("runs", [key]);
    const [payee, funded] = await view("lines", [key, 0]);
    assert.equal(payee, recipient);
    const [maker, a, b, end, start, duration, count, votes] = run;
    assert.deepEqual(
      [maker, a, b, duration, count, votes],
      [sponsor, ...reviewers, 60n, 1, i ? 0 : 3],
    );
    const reserve = await check("reserve" + (i + 1), sponsor, "reserve");
    assert(
      begin.block < reserve.block &&
        reserve.block < stop.block &&
        reserve.time < BigInt(begin.args[1]) &&
        reserve.time < end,
    );
    const [ref, , , , , , lines] = reserve.args;
    assert.deepEqual(reserve.args.slice(1, 6), [a, b, end, 0n, duration]);
    assert.equal(lines.length, 1);
    assert.equal(lines[0].recipient, recipient);
    assert(lines[0].proof.length > 2);
    inputs.add(lines[0].input);
    assert.equal(
      keccak256(
        encodeAbiParameters(
          [{ type: "address" }, { type: "bytes32" }],
          [maker, ref],
        ),
      ),
      key,
    );
    assert.deepEqual(reserve.event("Reserved"), { key, maker, ref });
    assert.deepEqual(reserve.event("ConfidentialTransfer", token), {
      from: sponsor,
      to: vault,
      amount: funded,
    });
    let previous = stop.block;
    if (!i) {
      for (const [j, reviewer] of reviewers.entries()) {
        const vote = await check("vote" + (j + 1), reviewer, "vote");
        assert(vote.block > previous && vote.time < end);
        previous = vote.block;
        assert.deepEqual(vote.args, [key, true]);
        assert.deepEqual(vote.event("Vote"), { key, reviewer, yes: true });
        if (j === 0) assert.equal(vote.events("Activated").length, 0);
        else {
          assert.equal(start, vote.time);
          assert.deepEqual(vote.event("Activated"), { key, start });
          assert(topup.block < vote.block && vote.block < returned.block);
          assert.equal(topup.value, returned.value + returned.fee + vote.fee);
        }
      }
    } else assert.equal(start, 0n);
    const who = i ? sponsor : recipient;
    const receipt = await check(i ? "refund" : "claim", who, "claim");
    assert(
      receipt.block > previous && receipt.time >= (i ? end : start + duration),
    );
    assert.deepEqual(receipt.args, [key, 0]);
    const moved = receipt.event("ConfidentialTransfer", token);
    assert.equal(moved.from, vault);
    assert.equal(moved.to, who);
    assert.deepEqual(receipt.event("Settlement"), {
      key,
      index: 0,
      payee: who,
      refund: !!i,
      moved: moved.amount,
    });
  }
  assert.equal(inputs.size, 2);
  assert.equal(unique.size, 13);
  assert.equal(await view("isOperator", [sponsor, vault], token), false);
  assert.equal(await view("allowance", [sponsor, token], standard), 0n);
  console.log(
    JSON.stringify(
      {
        chain: 97,
        vault,
        sponsor,
        recipient,
        reviewers,
        keys,
        records,
        costTBNB: formatEther(cost),
      },
      null,
      2,
    ),
  );
}
verify().catch((e) => {
  console.error(
    "Treasury validation failed",
    e.name,
    e.code || "RPC",
    e.stack?.split("\n").find((s) => s.includes("verify-treasury.mjs")),
  );
  process.exitCode = 1;
});

// One dashboard request, two distinct transfers and two distinct claimants.
// An encrypted handle links the events but does not disclose a payment amount.
async function verifyPayroll({ view, check, recipients }) {
  const [key] = keys;
  const [maker, first, second, deadline, start, duration, size, votes] =
    await view("runs", [key]);
  assert.deepEqual(
    [maker, first, second, duration, size, votes],
    [sponsor, ...[...reviewers].sort(), 60n, 2, 3],
  );
  const allow = await check("allow", maker, "setOperator", token);
  const fund = await check("fund", maker, "reserve");
  const revoke = await check("revoke", maker, "setOperator", token);
  assert.equal(allow.args[0], vault);
  assert.deepEqual(revoke.args, [vault, 0]);
  assert(
    allow.block < fund.block &&
      fund.block < revoke.block &&
      fund.time < BigInt(allow.args[1]),
  );
  const [ref, , , , , , lines] = fund.args;
  assert.equal(
    keccak256(
      encodeAbiParameters(
        [{ type: "address" }, { type: "bytes32" }],
        [maker, ref],
      ),
    ),
    key,
  );
  assert.deepEqual(fund.args.slice(1, 6), [
    first,
    second,
    deadline,
    0n,
    duration,
  ]);
  assert.deepEqual(fund.event("Reserved"), { maker, key, ref });
  assert.deepEqual(
    lines.map((line) => line.recipient),
    recipients,
  );
  assert.equal(new Set(lines.map((line) => line.input)).size, 2);
  assert(lines.every((line) => line.proof.length > 2));
  const transfers = fund.events("ConfidentialTransfer", token);
  assert.equal(transfers.length, 2);
  let previous = revoke.block;
  for (const [i, reviewer] of reviewers.entries()) {
    const vote = await check("vote" + (i + 1), reviewer, "vote");
    const gas = await check("gas" + (i + 1), recipients[1], null, reviewer);
    const change = await check(
      "return" + (i + 1),
      reviewer,
      null,
      recipients[1],
    );
    assert.equal(gas.value, change.value + change.fee + vote.fee);
    assert(gas.block < vote.block && vote.block < change.block);
    assert(vote.block > previous && vote.time < deadline);
    assert.deepEqual(vote.args, [key, true]);
    assert.deepEqual(vote.event("Vote"), { key, reviewer, yes: true });
    if (!i) assert.equal(vote.events("Activated").length, 0);
    else {
      assert.equal(vote.time, start);
      assert.deepEqual(vote.event("Activated"), { key, start });
    }
    previous = vote.block;
  }
  for (const [index, payee] of recipients.entries()) {
    const [who, funded] = await view("lines", [key, index]);
    assert.equal(who, payee);
    assert.deepEqual(transfers[index].args, {
      from: maker,
      to: vault,
      amount: funded,
    });
    const paid = await check("withdraw" + (index + 1), payee, "claim");
    assert(paid.block > previous && paid.time >= start + duration);
    assert.deepEqual(paid.args, [key, index]);
    const moved = paid.event("ConfidentialTransfer", token);
    assert.equal(moved.from, vault);
    assert.equal(moved.to, payee);
    assert.deepEqual(paid.event("Settlement"), {
      key,
      index,
      payee,
      refund: false,
      moved: moved.amount,
    });
  }
}
