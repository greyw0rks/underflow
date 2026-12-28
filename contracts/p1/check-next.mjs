import {
  createPublicClient,
  createWalletClient,
  http,
  parseAbi,
  encodeFunctionData,
  getAddress,
  parseEventLogs,
  formatEther,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bscTestnet, sepolia } from "viem/chains";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createFhevmClient, setFhevmRuntimeConfig } from "@fhevm/sdk/viem";
import * as chains from "@fhevm/sdk/chains";
import assert from "node:assert/strict";
const keyFile = ".local/live-recipient.key";
const escrow = getAddress(readFileSync(".local/next.address", "utf8")),
  token = process.env.NEXT_PUBLIC_ERC7984_ADDRESS;
const standard = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";
assert(escrow !== process.env.NEXT_PUBLIC_UNDERFLOW_ADDRESS);
const client = createPublicClient({
  chain: bscTestnet,
  transport: http(process.env.BSC_TESTNET_RPC_URL, {
    timeout: 15000,
    retryCount: 2,
  }),
});
const wallet = (file) =>
  createWalletClient({
    chain: bscTestnet,
    transport: http(process.env.BSC_TESTNET_RPC_URL),
    account: privateKeyToAccount(readFileSync(file, "utf8").trim()),
  });
const sender = wallet(".local/deployer.key"),
  recipient = wallet(keyFile),
  s = sender.account.address,
  r = recipient.account.address;
assert.equal(s, "0x67190F7005cAc5E435725cdCc56e0E318590c167");
const abi = [
  ...JSON.parse(readFileSync(".local/UnderflowNext.json")).abi,
  ...parseAbi([
    "function setOperator(address,uint48)",
    "function underlying() view returns(address)",
    "function confidentialBalanceOf(address) view returns(bytes32)",
    "function isOperator(address,address) view returns(bool)",
  ]),
];
const read = (functionName, args = [], address = escrow) =>
  client.readContract({ abi, address, functionName, args });
const file = ".local/next-run.json",
  state = existsSync(file)
    ? JSON.parse(readFileSync(file))
    : { sender: s, recipient: r };
assert.equal(state.recipient, r);
const save = () =>
  writeFileSync(file, JSON.stringify(state, null, 2), { mode: 0o600 });
const clock = async () => (await client.getBlock()).timestamp;
const stage = process.argv[2];
const value = 10000n;
const send = async (label, signer, to, fn, args = [], amount = 0n) => {
  if (!state[label]) {
    assert(process.argv.includes("--broadcast"));
    const data = fn
      ? encodeFunctionData({ abi, functionName: fn, args })
      : "0x";
    const gasPrice = await client.getGasPrice();
    const gas =
      ((await client.estimateGas({
        account: signer.account,
        to,
        data,
        value: amount,
      })) *
        13n) /
      10n;
    assert(gas * gasPrice < 500000000000000n && amount <= 500000000000000n);
    console.log(label, "gas cap", String(gas), formatEther(gas * gasPrice));
    state[label] = await signer.sendTransaction({
      to,
      data,
      value: amount,
      gas,
      gasPrice,
      type: "legacy",
    });
    save();
  }
  const receipt = await client.waitForTransactionReceipt({
    hash: state[label],
    confirmations: 2,
    timeout: 90000,
  });
  console.log(label, receipt.status, receipt.blockNumber, state[label]);
  assert.equal(receipt.status, "success");
  return receipt;
};
async function main() {
  assert.equal(await client.getChainId(), 97);
  const [asset, underlying, count, balance] = await Promise.all([
    read("asset"),
    read("underlying", [], token),
    read("count"),
    client.getBalance({ address: s }),
  ]);
  assert.equal(asset, token);
  assert.equal(underlying, standard);
  console.log(
    "streams",
    String(count),
    "gas balance",
    formatEther(balance),
    "test recipient",
    r,
  );
  console.log(
    "recipient gas",
    formatEther(await client.getBalance({ address: r })),
  );
  if (stage === "status") return;
  setFhevmRuntimeConfig({
    singleThread: true,
    wasmAssetLoadMode: "embedded-base64",
  });
  const fhe = createFhevmClient({
    chain: chains.bscTestnet,
    publicClient: client,
    options: {
      keyVerification: {
        chain: chains.sepolia,
        client: createPublicClient({
          chain: sepolia,
          transport: http("https://ethereum-sepolia-rpc.publicnode.com"),
        }),
      },
    },
  });
  assert.equal(
    escrow.toLowerCase(),
    "0x49fc14e6c905dad517d6eb770e14b7e316410b92",
  );
  assert.equal(r.toLowerCase(), "0x46b60a6ccb69c20d01628fc1831058318a8b3c24");
  async function decode(h, contractAddress, signer = sender) {
    const transportKeyPair = await fhe.generateTransportKeyPair();
    const signedPermit = await fhe.signDecryptionPermit({
      contractAddresses: [contractAddress],
      signer: {
        signTypedData: (params) =>
          signer.signTypedData({ ...params, account: signer.account }),
      },
      signerAddress: signer.account.address,
      transportKeyPair,
      startTimestamp: Number(await clock()) - 60,
      durationSeconds: 86400,
    });
    return BigInt(
      (
        await fhe.decryptValue({
          encryptedValue: h,
          contractAddress,
          transportKeyPair,
          signedPermit,
        })
      ).value,
    );
  }
  assert.equal(token, "0xbD875FBC6048461f703691793049Da082CeF9e78");
  if (!state.open) {
    assert.equal(
      count,
      0n,
      "Use the original transaction journal to verify this deployment",
    );
    assert(balance > 650000000000000n);
    const h = await read("confidentialBalanceOf", [s], token);
    assert((await decode(h, token)) >= value);
    const proof = await fhe.encryptValue({
      contractAddress: escrow,
      userAddress: s,
      value: { type: "uint64", value },
    });
    const args = [
      r,
      Number(await clock()) + 7200,
      60,
      3,
      proof.encryptedValue,
      proof.inputProof,
    ];
    try {
      if (!(await read("isOperator", [s, escrow], token)))
        await send(
          "auth" + String(await clock()),
          sender,
          token,
          "setOperator",
          [escrow, Number(await clock()) + 600],
        );
      await send("open", sender, escrow, "open", args);
      await assert.rejects(
        client.simulateContract({
          account: s,
          address: escrow,
          abi,
          functionName: "open",
          args,
        }),
        /revert/i,
      );
      console.log("Repeat input declined");
    } finally {
      if (await read("isOperator", [s, escrow], token))
        await send(
          "revoke" + String(await clock()),
          sender,
          token,
          "setOperator",
          [escrow, 0],
        );
    }
  }
  assert.equal(await read("isOperator", [s, escrow], token), false);
  const receipt = await client.waitForTransactionReceipt({
    hash: state.open,
    confirmations: 2,
  });
  const id = parseEventLogs({
    abi,
    logs: receipt.logs,
    eventName: "Opened",
  }).find((e) => getAddress(e.address) === escrow).args.id;
  assert.equal(await read("ownerOf", [id]), r);
  const t = await read("streams", [id]);
  assert.equal(t[0], s);
  assert.equal(await decode(t[6], escrow, recipient), value);
  console.log("Funded amount verified by recipient");
  assert(t[4] || t[1] > (await clock()));
  const cancelled = await send("cancel", sender, escrow, "cancel", [id]);
  const retry = await send("retry", sender, escrow, "retryRefund", [id]);
  assert.equal(await decode(await read("refunded", [id]), escrow), value);
  for (const [tx, expected] of [
    [cancelled, value],
    [retry, 0n],
  ]) {
    const pid = parseEventLogs({ abi, logs: tx.logs, eventName: "Recorded" })[0]
      .args.payment;
    const p = await read("payments", [pid]);
    assert.equal(p[0], id);
    assert(p[3]);
    assert.equal(p[4], s);
    assert.equal(await decode(p[5], escrow), expected);
  }
  console.log(
    "PASS actual full refund, zero duplicate and encrypted reporting",
  );
}
main().catch((e) => {
  console.error(e.name, e.shortMessage || e.message.slice(0, 125));
  process.exitCode = 1;
});
