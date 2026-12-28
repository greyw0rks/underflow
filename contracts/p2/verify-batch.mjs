// Read-only chain-97 verification. No account, key or decryption permit required.
import assert from "node:assert/strict";
import {
  createPublicClient,
  http,
  parseAbi,
  decodeFunctionData,
  decodeAbiParameters,
  parseEventLogs,
  getAddress,
  keccak256,
} from "viem";
import { bscTestnet } from "viem/chains";
import { nextEscrow, publicId } from "../../src/lib/deployments.ts";
const client = createPublicClient({
  chain: bscTestnet,
  transport: http(process.env.BSC_TESTNET_RPC_URL),
});
const sender = "0xA4411eB5F29Cf7B9C0Ec8aAeFfb2F4076095b303";
const executor = "0xB95063c4A40d5814e04bCdfA2CD94695E38Da424";
const token = "0xbD875FBC6048461f703691793049Da082CeF9e78";
const recipients = [
  "0x46b60A6CCb69C20d01628FC1831058318a8B3c24",
  "0xfD00768361c2049EdD40fF587967f3980E76BA4C",
];
const hash =
  "0x7adb035833e0087cde8f5ea8ed319f1c8f52d130c55661b8b5e9e6073dbf2edf";
const withdrawals = [
  "0x029b05d55821141ddbb94f40cce9ad5b3fad607fdce6a1a73b02b5e89ff52c58",
  "0x3c4ded9f746166eff842f11225a635ca4f0268811ed9f9be2a4f5a143986e6e3",
];
const abi = parseAbi([
  "function execute(bytes32,bytes)",
  "function open(address,uint64,uint64,uint8,bytes32,bytes) returns (uint256)",
  "function isOperator(address,address) view returns(bool)",
  "event Opened(uint256 indexed id,address indexed sender,address indexed owner)",
  "event ConfidentialTransfer(address indexed from,address indexed to,bytes32 indexed amount)",
  "event Settlement(uint256 indexed id,address indexed beneficiary,bool refund,bytes32 moved)",
]);
async function verify() {
  assert.equal(await client.getChainId(), 97);
  const [tx, r, implementation, code, operator] = await Promise.all([
    client.getTransaction({ hash }),
    client.getTransactionReceipt({ hash }),
    client.getCode({ address: executor }),
    client.getCode({ address: sender }),
    client.readContract({
      address: token,
      abi,
      functionName: "isOperator",
      args: [sender, nextEscrow],
    }),
  ]);
  assert.equal(
    keccak256(implementation),
    "0x7fa17b5f6b758bba8afb8ab87c36bf9150ad81c886e4355d0864deec2fa1778c",
  );
  assert(
    !code && !operator,
    "Test wallet delegation or escrow access remains active",
  );
  assert.equal(r.status, "success");
  assert.equal(r.blockNumber, 151169202n);
  assert.equal(getAddress(tx.from), sender);
  assert.equal(getAddress(tx.to), sender);
  assert.equal(tx.value, 0n);
  const outer = decodeFunctionData({ abi, data: tx.input });
  assert.equal(outer.functionName, "execute");
  assert.equal(outer.args[0], "0x01" + "00".repeat(31));
  const [calls] = decodeAbiParameters(
    [
      {
        type: "tuple[]",
        components: [
          { type: "address" },
          { type: "uint256" },
          { type: "bytes" },
        ],
      },
    ],
    outer.args[1],
  );
  const events = (receipt, eventName, address) =>
    parseEventLogs({ abi, eventName, logs: receipt.logs }).filter(
      (e) => getAddress(e.address) === address,
    );
  const opens = events(r, "Opened", nextEscrow);
  const transfers = events(r, "ConfidentialTransfer", token);
  for (const list of [calls, opens, transfers]) assert.equal(list.length, 2);
  for (const [i, [to, value, data]] of calls.entries()) {
    assert.equal(to, nextEscrow);
    assert.equal(value, 0n);
    const call = decodeFunctionData({ abi, data });
    assert.equal(call.functionName, "open");
    assert.deepEqual(call.args.slice(0, 4), [recipients[i], 0n, 60n, 0]);
    const id = BigInt(i + 2);
    assert.deepEqual(opens[i].args, { id, sender, owner: recipients[i] });
    assert.equal(transfers[i].args.from, sender);
    assert.equal(transfers[i].args.to, nextEscrow);
    assert(transfers[i].logIndex < opens[i].logIndex);
    if (i) assert(opens[i - 1].logIndex < transfers[i].logIndex);
    const payment = await client.getTransactionReceipt({
      hash: withdrawals[i],
    });
    assert.equal(payment.status, "success");
    assert.equal(getAddress(payment.from), recipients[i]);
    assert.equal(getAddress(payment.to), nextEscrow);
    const settled = events(payment, "Settlement", nextEscrow);
    const paid = events(payment, "ConfidentialTransfer", token);
    assert.equal(settled.length, 1);
    assert.equal(paid.length, 1);
    assert.equal(paid[0].args.from, nextEscrow);
    assert.equal(paid[0].args.to, recipients[i]);
    assert.deepEqual(settled[0].args, {
      id,
      beneficiary: recipients[i],
      refund: false,
      moved: paid[0].args.amount,
    });
    console.log(
      "Verified opening and withdrawal",
      String(publicId(id, nextEscrow)),
      hash,
      transfers[i].logIndex,
    );
  }
}
verify().catch((e) => {
  console.error("Batch verification failed", e.name, e.code || "RPC");
  process.exitCode = 1;
});
