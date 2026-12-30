// Local only. Exercise the actual escrow control flow with a deterministic asset.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import solc from "solc";
import { createWalletClient, publicActions, http, toHex } from "viem";
import { foundry } from "viem/chains";
const read = (f) => readFileSync("contracts/" + f, "utf8");
const sources = {
  "TeamTreasury.sol": { content: read("TeamTreasury.sol") },
  "MilestoneVault.sol": { content: read("MilestoneVault.sol") },
  "Fixtures.sol": { content: read("p1/Fixtures.sol") },
  "UnderflowNext.sol": { content: read("UnderflowNext.sol") },
  "Reporting.sol": { content: read("Reporting.sol") },
  "@fhevm/solidity/lib/FHE.sol": { content: read("p1/Plain.sol") },
  "@fhevm/solidity/config/ZamaConfig.sol": {
    content: "pragma solidity ^0.8.28; abstract contract ZamaBscConfig {}",
  },
};
const out = JSON.parse(
  solc.compile(
    JSON.stringify({
      language: "Solidity",
      sources,
      settings: {
        optimizer: { enabled: true, runs: 200 },
        viaIR: true,
        evmVersion: "cancun",
        outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
      },
    }),
    {
      import: (p) => ({ contents: readFileSync("node_modules/" + p, "utf8") }),
    },
  ),
);
for (const e of out.errors || [])
  if (e.severity === "error") throw Error(e.formattedMessage);
const port = 18548;
const proc = spawn(
  "anvil",
  ["--silent", "--port", String(port), "--host", "127.0.0.1"],
  { stdio: "ignore" },
);
try {
  await new Promise((resolve, reject) => {
    proc.once("error", reject);
    proc.once("exit", () => reject(Error("Anvil exited")));
    setTimeout(resolve, 1200);
  });
  const c = createWalletClient({
    chain: foundry,
    transport: http("http://127.0.0.1:" + port),
  }).extend(publicActions);
  assert.equal(await c.getChainId(), 31337);
  const [sender, owner, buyer] = await c.getAddresses();
  const mined = async (hash) => {
    const r = await c.waitForTransactionReceipt({ hash: await hash });
    assert.equal(r.status, "success");
    return r;
  };
  async function deploy(name, args = []) {
    const x =
      out.contracts["Fixtures.sol"][name] ||
      out.contracts["MilestoneVault.sol"][name] ||
      out.contracts["TeamTreasury.sol"][name];
    const r = await mined(
      c.deployContract({
        abi: x.abi,
        bytecode: "0x" + x.evm.bytecode.object,
        args,
        account: sender,
      }),
    );
    return { abi: x.abi, address: r.contractAddress };
  }
  const asset = await deploy("TestAsset"),
    receiver = await deploy("Receiver"),
    esc = await deploy("MilestoneVault", [asset.address]);
  const get = (fn, args = [], contract = esc) =>
    c.readContract({ ...contract, functionName: fn, args });
  const run = (fn, args = [], account = sender, contract = esc) =>
    mined(c.writeContract({ ...contract, account, functionName: fn, args }));
  const reject = async (fn, args, account = sender) =>
    assert.rejects(
      c.simulateContract({ ...esc, account, functionName: fn, args }),
      /revert/i,
    );
  const set = (cap, fail = false) => run("set", [cap, fail], sender, asset);
  const clock = async () => Number((await c.getBlock()).timestamp);
  const jump = async (seconds) => {
    await c.request({ method: "evm_increaseTime", params: [seconds] });
    await c.request({ method: "evm_mine" });
  };
  const input = (n) => toHex(n, { size: 32 });
  const [, , , a, b, d] = await c.getAddresses();
  const until = (await clock()) + 3600;
  const award = (value, reviewers = [a, b, d], threshold = 2) => [
    owner,
    input(900),
    until,
    reviewers,
    threshold,
    input(value),
    "0x11",
  ];
  await reject("fund", award(10, [a, a]));
  await reject("fund", award(10, [owner, a]));
  await reject("fund", award(10, [sender, a]));
  await reject("fund", award(10, [a, b], 1));
  await run("fund", award(10));
  await reject("fund", award(10));
  await run("fund", award(20));
  const vote = [1n, input(900), true];
  for (const who of [sender, owner, buyer]) await reject("vote", vote, who);
  await reject("vote", [1n, input(901), true], a);
  await run("vote", vote, a);
  await reject("vote", vote, a);
  await reject("claim", [1n], owner);
  await reject("claim", [1n], sender);
  await run("vote", [1n, input(900), false], a);
  await run("vote", vote, b);
  await reject("claim", [1n], owner);
  await run("vote", vote, d);
  await reject("vote", [1n, input(900), false], d);
  await reject("claim", [1n], buyer);
  await set(4, true);
  await reject("claim", [1n], owner);
  await set(4);
  await run("claim", [1n], owner);
  assert.equal(await get("payouts", [owner], asset), 4n);
  await jump(3700);
  await reject("vote", [2n, input(900), true], a);
  await reject("claim", [2n], owner);
  await reject("claim", [1n], sender);
  await set(100);
  for (let i = 0; i < 2; i++) {
    await run("claim", [1n], owner);
    await run("claim", [2n], sender);
  }
  assert.equal(await get("payouts", [owner], asset), 10n);
  assert.equal(await get("payouts", [sender], asset), 20n);
  console.log(
    "PASS threshold, isolation, deadlines, replay, partial payout, expiry refund",
  );
  const treasury = await deploy("TeamTreasury", [asset.address]);
  const pay = (fn, args, actor = sender) => run(fn, args, actor, treasury);
  const deny = (functionName, args, account = sender) =>
    assert.rejects(
      c.simulateContract({ ...treasury, functionName, args, account }),
      /revert/i,
    );
  const deadline = (await clock()) + 600;
  const payload = [
    input(1),
    a,
    b,
    deadline,
    deadline,
    100,
    [
      [owner, input(100), "0x12"],
      [buyer, input(70), "0x12"],
    ],
  ];
  await deny("reserve", [input(1), a, a, ...payload.slice(3)]);
  await deny("reserve", [input(1), a, owner, ...payload.slice(3)]);
  await deny("reserve", [input(1), a, sender, ...payload.slice(3)]);
  const key = (
    await c.simulateContract({
      ...treasury,
      functionName: "reserve",
      args: payload,
      account: sender,
    })
  ).result;
  await pay("reserve", payload);
  await deny("reserve", payload);
  await deny("reserve", [input(2), ...payload.slice(1)]);
  await deny("vote", [key, true], d);
  await deny("vote", [key, true], sender);
  await pay("vote", [key, true], a);
  await deny("vote", [key, true], a);
  await deny("claim", [key, 0], owner);
  await pay("vote", [key, false], a);
  await pay("vote", [key, true], b);
  await pay("vote", [key, true], a);
  await deny("vote", [key, false], a);
  await deny("claim", [key, 0], owner);
  const refund = [
    input(3),
    a,
    b,
    deadline,
    0,
    100,
    [[buyer, input(40), "0x12"]],
  ];
  const other = (
    await c.simulateContract({
      ...treasury,
      functionName: "reserve",
      args: refund,
      account: sender,
    })
  ).result;
  await pay("reserve", refund);
  await deny("claim", [other, 0]);
  await jump(deadline - (await clock()) + 50);
  await deny("claim", [key, 0]);
  await deny("claim", [key, 0], buyer);
  await deny("vote", [other, true], b);
  await deny("claim", [other, 0], buyer);
  await pay("claim", [key, 0], owner);
  const partial = await get("payouts", [owner], asset);
  assert(partial >= 60n && partial < 80n);
  await jump(100);
  await set(30);
  await pay("claim", [other, 0]);
  await set(100);
  for (let i = 0; i < 2; i++) {
    await pay("claim", [other, 0]);
    await pay("claim", [key, 0], owner);
    await pay("claim", [key, 1], buyer);
  }
  assert.equal(await get("payouts", [sender], asset), 60n);
  assert.equal(await get("payouts", [owner], asset), 110n);
  assert.equal(await get("payouts", [buyer], asset), 70n);
  console.log(
    "PASS treasury quorum, signer isolation, locked schedule, replay, partial payment, expiry refund",
  );
} finally {
  proc.kill();
}
