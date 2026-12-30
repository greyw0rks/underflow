import { atomicSupport, explanations } from "./atomicSupport";
import {
  encodeFunctionData,
  getAddress,
  parseAbi,
  parseEventLogs,
  parseUnits,
  type Address,
  type Hex,
} from "viem";
import { session, confidential, WalletNotice } from "./wallet";
import { nextEscrow, publicId, legacy, v2 } from "./deployments";
import type { Opening } from "../../sdk/schedules";

const token = getAddress("0xbD875FBC6048461f703691793049Da082CeF9e78");
export const excluded = [
  legacy,
  v2,
  nextEscrow,
  token,
  "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
  "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36",
];
const abi = parseAbi([
  "function asset() view returns (address)",
  "function confidentialBalanceOf(address) view returns(bytes32)",
  "function isOperator(address,address) view returns(bool)",
  "function open(address,uint64,uint64,uint8,bytes32,bytes) returns (uint256)",
  "function streams(uint256) view returns (address,uint64,uint64,uint64,uint64,uint8,bytes32,bytes32)",
  "event Opened(uint256 indexed id,address indexed sender,address indexed owner)",
]);
export type Submission = {
  kind: "batch" | "single";
  ref: string;
  size: number;
};
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new WalletNotice(message);
}
export async function submit(
  account: Address,
  rows: Opening[],
  active: () => boolean,
  release?: () => Promise<void>,
) {
  const s = await session(),
    { client, wallet, account: user } = s;
  const base = { address: nextEscrow, abi } as const;
  check(
    user === getAddress(account) &&
      active() &&
      rows.length > 0 &&
      rows.length <= 8,
    "Reconnect the sending wallet.",
  );
  if (rows.length > 1) {
    const { state } = await atomicSupport(user, (params) =>
      wallet.request(
        { method: "wallet_getCapabilities", params },
        { retryCount: 0 },
      ),
    );
    check(state === "supported", explanations[state]);
  }
  check(
    (await client.readContract({ ...base, functionName: "asset" })) === token,
    "Escrow token mismatch.",
  );
  check(
    await client.readContract({
      address: token,
      abi,
      functionName: "isOperator",
      args: [user, nextEscrow],
    }),
    "Authorize the escrow first.",
  );
  const now = (await client.getBlock()).timestamp;
  let total = 0n;
  for (const row of rows) {
    const address = getAddress(row.recipient);
    check(
      address !== user &&
        !excluded.some((x) => getAddress(x) === address) &&
        !(await client.getCode({ address })),
      "Use a different externally owned recipient wallet.",
    );
    check(
      !row.start || BigInt(row.start) > now,
      "Start passed. Reconcile receipts and revise remaining dates.",
    );
    total += parseUnits(row.amount, 6);
  }
  check(
    active() &&
      confirm(
        "Open " +
          rows.length +
          " scheduled streams for the reviewed wallets? Approve a one-day balance permit, then confirm funding. Check actual deposits after opening.",
      ),
    "Opening cancelled.",
  );
  const fhe = await confidential(s);
  const encryptedValue = await client.readContract({
    address: token,
    abi,
    functionName: "confidentialBalanceOf",
    args: [user],
  });
  check(BigInt(encryptedValue), "Wrap test tokens first.");
  const transportKeyPair = await fhe.generateTransportKeyPair();
  const signedPermit = await fhe.signDecryptionPermit({
    contractAddresses: [token],
    signer: wallet,
    signerAddress: user,
    transportKeyPair,
    startTimestamp: Number(now) - 30,
    durationSeconds: 86400,
  });
  const decoded = await fhe.decryptValue({
    encryptedValue,
    contractAddress: token,
    transportKeyPair,
    signedPermit,
  });
  check(
    BigInt(decoded.value) >= total,
    "Insufficient confidential balance for this group.",
  );
  const calls = [];
  for (const row of rows) {
    check(active(), "View changed. Review again.");
    const proof = await fhe.encryptValue({
      contractAddress: nextEscrow,
      userAddress: user,
      value: { type: "uint64", value: parseUnits(row.amount, 6) },
    });
    calls.push({
      to: nextEscrow,
      data: encodeFunctionData({
        abi,
        functionName: "open",
        args: [
          getAddress(row.recipient),
          BigInt(row.start),
          BigInt(row.seconds),
          row.flags,
          proof.encryptedValue,
          proof.inputProof,
        ],
      }),
    });
  }
  check(
    (await wallet.getAddresses())[0] === user &&
      (await client.getChainId()) === 97 &&
      active() &&
      !document.hidden,
    "Wallet or view changed.",
  );
  if (release) {
    await release();
    check(
      active() &&
        !document.hidden &&
        (await wallet.getAddresses())[0] === user &&
        (await client.getChainId()) === 97,
      "Authorization consumed. Wallet or view changed. Reconcile before retrying.",
    );
  }
  if (calls.length === 1)
    return {
      kind: "single",
      ref: await wallet.sendTransaction({ account: user, ...calls[0] }),
      size: 1,
    } as const;
  const result = await wallet.sendCalls({
    account: user,
    calls,
    forceAtomic: true,
    experimental_fallback: false,
  });
  return { kind: "batch", ref: result.id, size: rows.length } as const;
}
// A call bundle ID is wallet-local. Only its resolved transaction hash goes to Teams.
export async function recoverBatchHash(account: string, ref: string) {
  check(
    ref.length > 0 && ref.length <= 512 && !/\s/.test(ref),
    "Enter the original wallet batch reference.",
  );
  const { wallet, client, account: user } = await session();
  check(
    user === getAddress(account) && (await client.getChainId()) === 97,
    "Reconnect the sending wallet on BSC testnet.",
  );
  const status = await wallet.getCallsStatus({ id: ref });
  check(status.status !== "pending", "Still pending. Check again shortly.");
  check(
    status.chainId === 97 &&
      status.status === "success" &&
      status.atomic &&
      status.receipts?.length === 1,
    "Batch unverified. Review wallet history before starting again.",
  );
  const hash = status.receipts[0].transactionHash;
  check(
    /^0x[a-fA-F0-9]{64}$/.test(hash) &&
      !document.hidden &&
      (await wallet.getAddresses())[0] === user &&
      (await client.getChainId()) === 97,
    "Check the batch receipt and reconnect the original wallet.",
  );
  return hash;
}

export async function reconcileProgram(
  account: Address,
  rows: Opening[],
  submission: Submission,
) {
  const { client, account: user } = await session();
  check(user === getAddress(account), "Reconnect the sending wallet.");
  const hash =
    submission.kind === "batch"
      ? await recoverBatchHash(account, submission.ref)
      : (submission.ref as Hex);
  const receipt = await client
    .getTransactionReceipt({ hash })
    .catch(() => undefined);
  check(
    receipt?.status === "success",
    "Receipt pending or reverted. Review wallet history.",
  );
  const events = parseEventLogs({
    abi,
    eventName: "Opened",
    logs: receipt.logs,
  }).filter((l) => getAddress(l.address) === nextEscrow);
  check(
    events.length === rows.length,
    "Unexpected opening count. Check receipt.",
  );
  return Promise.all(
    events.map(async ({ args }, i) => {
      const row = rows[i];
      const [sender, start, duration, , , flags] = await client.readContract({
        address: nextEscrow,
        abi,
        functionName: "streams",
        args: [args.id],
        blockNumber: receipt.blockNumber,
      });
      check(
        args.sender === user &&
          args.owner === getAddress(row.recipient) &&
          sender === user &&
          (!row.start || start === BigInt(row.start)) &&
          duration === BigInt(row.seconds) &&
          flags === row.flags,
        "Opening terms differ. Review the transaction.",
      );
      return { hash, id: String(publicId(args.id, nextEscrow)) };
    }),
  );
}

export async function teamOperator(account: Address, enable: boolean) {
  const { wallet, client, account: user } = await session();
  check(
    user === account &&
      (await client.readContract({
        address: nextEscrow,
        abi,
        functionName: "asset",
      })) === token,
    "Check the wallet and escrow.",
  );
  const block = await client.getBlock();
  if (
    !confirm(
      enable
        ? "Allow the Next escrow to transfer confidential tokens for ten minutes? The operator permission has no amount limit."
        : "Revoke the Next escrow operator?",
    )
  )
    throw new WalletNotice("Cancelled.");
  const hash = await wallet.writeContract({
    account: user,
    address: token,
    abi: parseAbi(["function setOperator(address,uint48)"]),
    functionName: "setOperator",
    args: [nextEscrow, enable ? Number(block.timestamp) + 600 : 0],
  });
  return hash;
}
