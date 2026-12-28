// Local only. Exercise the actual escrow control flow with a deterministic asset.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import solc from "solc";
import { createWalletClient, publicActions, http, toHex } from "viem";
import { foundry } from "viem/chains";
const read = (f) => readFileSync("contracts/" + f, "utf8");
const sources = {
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
const port = 18545;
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
      out.contracts["UnderflowNext.sol"][name];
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
    esc = await deploy("UnderflowNext", [asset.address]);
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
  const future = (await clock()) + 2000;
  const open = (recipient, n, start = future) => [
    recipient,
    start,
    60,
    7,
    input(n),
    "0x01",
  ];
  await reject("open", open(esc.address, 90));
  await reject("open", open(asset.address, 90));
  await run("open", open(receiver.address, 1));
  assert(await get("received", [], receiver));
  await reject("open", open(owner, 1));
  await reject("open", open(owner, 2).with(2, 59));
  await reject("open", open(owner, 2).with(2, 3153600001));
  await set(100);
  await run("open", open(owner, 100));
  const id = 2n;
  await set(0, true);
  await reject("cancel", [id]);
  assert.equal((await get("streams", [id]))[4], 0n);
  await reject("retryRefund", [id]);
  await set(0);
  await run("cancel", [id]);
  const refunded = async () => BigInt(await get("refunded", [id]));
  assert.equal(await refunded(), 0n);
  await reject("retryRefund", [id], owner);
  await set(31);
  await run("retryRefund", [id]);
  assert.equal(await refunded(), 31n);
  await set(100);
  await run("retryRefund", [id]);
  await run("retryRefund", [id]);
  assert.equal(await refunded(), 100n);
  assert.equal(await get("payouts", [sender], asset), 100n);
  assert.equal(BigInt((await get("payments", [4n]))[5]), 0n);
  await set(0);
  await run("open", open(owner, 7, 0));
  assert.equal(BigInt((await get("streams", [3n]))[6]), 0n);
  await set(120);
  await run("open", open(owner, 120, 0));
  await run("transferFrom", [owner, buyer, 4n], owner);
  await reject("withdraw", [4n], owner);
  await jump(72 * 3600);
  await set(0, true);
  await reject("withdraw", [4n], buyer);
  await set(0);
  await run("withdraw", [4n], buyer);
  await set(120);
  await run("withdrawPartial", [4n, input(23), "0x01"], buyer);
  await reject("withdrawPartial", [4n, input(23), "0x01"], buyer);
  await run("withdraw", [4n], buyer);
  await run("withdraw", [4n], buyer);
  assert.equal(await get("payouts", [buyer], asset), 120n);
  assert.equal(BigInt((await get("streams", [4n]))[7]), 120n);
  assert.equal(await get("paymentCount"), 8n);
  const uri = await get("tokenURI", [id]);
  assert.equal(
    JSON.parse(Buffer.from(uri.split(",")[1], "base64")).description,
    "Cancelled",
  );
  console.log(
    "PASS mint callbacks, replay, limits, cancellation rollback, zero/short/full retries, ownership, late payout, reporting and metadata",
  );
} finally {
  proc.kill();
}
