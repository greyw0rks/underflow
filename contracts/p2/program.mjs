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
      if (id === "./deployments") return next("./deployments.ts", context);
    }
    return next(id, context);
  },
});
const { submit, reconcileProgram } = await import("../../src/lib/program.ts");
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
      getCapabilities: async () => ({ atomic: { status: "supported" } }),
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
  const submission = await submit(user, openings, () => true);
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
