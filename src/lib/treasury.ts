import {
  parseAbi,
  keccak256,
  encodeAbiParameters,
  stringToHex,
  parseUnits,
  getAddress,
  type Address,
  type Hex,
  zeroAddress,
} from "viem";
import { session, confidential, WalletNotice } from "./wallet";
import { teamPlan, type Draft } from "./teamPlan";
import deployment from "../../contracts/p2/treasury-deployment.json";

export const address = getAddress(deployment.address);
const token = getAddress(deployment.token);
const abi = parseAbi([
  "function asset() view returns(address)",
  "function runs(bytes32) view returns(address,address,address,uint64,uint64,uint64,uint8,uint8)",
  "function lines(bytes32,uint8) view returns(address,bytes32,bytes32)",
  "function reserve(bytes32,address,address,uint64,uint64,uint64,(address recipient,bytes32 input,bytes proof)[]) returns(bytes32)",
  "function vote(bytes32,bool)",
  "function claim(bytes32,uint8)",
  "function isOperator(address,address) view returns(bool)",
  "function setOperator(address,uint48)",
]);
export const reference = (id: string) =>
  keccak256(stringToHex("Underflow team payroll / " + id));
export const treasuryKey = (maker: string, id: string) =>
  keccak256(
    encodeAbiParameters(
      [{ type: "address" }, { type: "bytes32" }],
      [getAddress(maker), reference(id)],
    ),
  );
type Reserve = {
  maker: Address;
  signers: Address[];
  created: string;
  expires: string;
  draft: Draft;
};
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new WalletNotice(message);
}
async function connect(who?: string) {
  const s = await session();
  const { client, wallet, account } = s,
    base = { abi, address };
  const verify = async () =>
    check(
      !document.hidden &&
        (await client.getChainId()) === 97 &&
        (await wallet.getAddresses())[0] === account,
      "Wallet or network changed.",
    );
  check(
    (!who || who === account) &&
      (await client.readContract({ ...base, functionName: "asset" })) === token,
    "Check the treasury and connected account.",
  );
  await verify();
  return { ...s, base, verify };
}
export async function permission(who: string, on: boolean) {
  const { client, wallet, account, verify } = await connect(who);
  check(
    confirm(
      on
        ? "Allow the treasury to transfer confidential tokens for ten minutes without an amount cap?"
        : "Revoke treasury authorization?",
    ),
    "Cancelled.",
  );
  const block = await client.getBlock();
  await verify();
  return wallet.writeContract({
    abi,
    address: token,
    account,
    functionName: "setOperator",
    args: [address, on ? Number(block.timestamp) + 600 : 0],
  });
}
const deadline = (r: Reserve) =>
  BigInt(
    Math.min(
      r.draft.start || Infinity,
      Math.floor(Date.parse(r.expires) / 1000),
    ),
  );
export async function fundRun(id: string, who: string, r: Reserve) {
  const { client, wallet, account, base, verify } = await connect(who);
  const plan = teamPlan(r.draft, r.maker);
  const key = treasuryKey(account, id);
  check(
    account === r.maker &&
      r.signers.length === 2 &&
      plan.draft.program !== "recurring",
    "Review the authorized payroll.",
  );
  check(
    (
      await client.readContract({ ...base, functionName: "runs", args: [key] })
    )[0] === zeroAddress,
    "Already reserved. Check the treasury.",
  );
  check(
    await client.readContract({
      abi,
      address: token,
      functionName: "isOperator",
      args: [account, address],
    }),
    "Authorize treasury first.",
  );
  check(
    deadline(r) > (await client.getBlock()).timestamp,
    "Approval window closed.",
  );
  check(
    confirm(
      "Reserve these locked payments? Both reviewers permanently receive access to funded amounts. Wallets and schedules are public.\n" +
        r.draft.csv +
        "\nReviewers: " +
        r.signers.join(", ") +
        "\nVote by " +
        new Date(Number(deadline(r)) * 1000).toISOString(),
    ),
    "Cancelled.",
  );
  const fhe = await confidential({ client, wallet, account });
  const deposits = [];
  for (const line of plan.openings) {
    const proof = await fhe.encryptValue({
      contractAddress: address,
      userAddress: account,
      value: { type: "uint64", value: parseUnits(line.amount, 6) },
    });
    deposits.push({
      recipient: getAddress(line.recipient),
      input: proof.encryptedValue,
      proof: proof.inputProof,
    });
  }
  await verify();
  return wallet.writeContract({
    ...base,
    account,
    functionName: "reserve",
    args: [
      reference(id),
      r.signers[0],
      r.signers[1],
      deadline(r),
      BigInt(r.draft.start),
      BigInt(plan.openings[0].seconds),
      deposits,
    ],
  });
}
export async function readRun(key: Hex, who?: string) {
  const { client, account, base } = await connect(who);
  const block = await client.getBlock();
  const [maker, first, second, end, start, duration, count, votes] =
    await client.readContract({
      ...base,
      functionName: "runs",
      args: [key],
      blockNumber: block.number,
    });
  check(
    maker !== zeroAddress,
    "No deposit found yet. Check any pending transaction before retrying.",
  );
  const lines = await Promise.all(
    Array.from({ length: count }, (_, i) =>
      client.readContract({
        ...base,
        functionName: "lines",
        args: [key, i],
        blockNumber: block.number,
      }),
    ),
  );
  return {
    key,
    account,
    maker,
    first,
    second,
    end,
    start,
    duration,
    votes,
    lines,
    state:
      votes === 3
        ? "activated"
        : block.timestamp >= end
          ? "refundable"
          : "voting",
  };
}
export type TreasuryRun = Awaited<ReturnType<typeof readRun>>;
export async function voteRun(
  id: string,
  who: string,
  r: Reserve,
  yes: boolean,
) {
  const key = treasuryKey(r.maker, id);
  const current = await readRun(key, who);
  const { account, client, wallet, base, verify } = await connect(who);
  check(
    r.signers.includes(account) && current.state === "voting",
    "Only the two designated signers can vote before the deadline.",
  );
  if (yes) {
    const plan = teamPlan(
      r.draft,
      r.maker,
      Math.floor(Date.parse(r.created) / 1000),
    );
    check(
      current.maker === r.maker &&
        current.first === r.signers[0] &&
        current.second === r.signers[1] &&
        current.end === deadline(r) &&
        current.start === BigInt(r.draft.start) &&
        current.duration === BigInt(plan.openings[0].seconds) &&
        current.lines.length === plan.openings.length,
      "Treasury terms differ from this request.",
    );
    check(
      confirm(
        "Sign a one-day decryption permit to compare actual deposits against the approved payroll?",
      ),
      "Cancelled.",
    );
    const { decrypt } = await permit({ client, wallet, account });
    for (const [i, [recipient, amount]] of current.lines.entries()) {
      const expected = plan.openings[i];
      check(
        recipient === getAddress(expected.recipient) &&
          (await decrypt(amount)) === parseUnits(expected.amount, 6),
        "Allocation mismatch. Do not approve.",
      );
    }
  }
  check(
    confirm(
      yes
        ? "All funded allocations match. Approve this payroll? The second vote permanently activates the streams.\n" +
            r.draft.csv
        : "Withdraw your onchain vote?",
    ),
    "Cancelled.",
  );
  await verify();
  return wallet.writeContract({
    ...base,
    account,
    functionName: "vote",
    args: [key, yes],
  });
}
export async function permit(
  s: Awaited<ReturnType<typeof session>>,
  contractAddress: Address = address,
) {
  const fhe = await confidential(s);
  const transportKeyPair = await fhe.generateTransportKeyPair();
  const signedPermit = await fhe.signDecryptionPermit({
    contractAddresses: [contractAddress],
    signer: s.wallet,
    signerAddress: s.account,
    transportKeyPair,
    startTimestamp: Number((await s.client.getBlock()).timestamp) - 30,
    durationSeconds: 86400,
  });
  return {
    decrypt: async (encryptedValue: Hex) =>
      BigInt(
        (
          await fhe.decryptValue({
            encryptedValue,
            contractAddress,
            transportKeyPair,
            signedPermit,
          })
        ).value,
      ),
  };
}
export async function settle(row: TreasuryRun, i: number, read: boolean) {
  const s = await connect(row.account);
  const [recipient, funded, paid] = row.lines[i];
  check(
    s.account === row.maker || s.account === recipient,
    "Connect the sponsor or recipient.",
  );
  if (read) {
    const { decrypt } = await permit(s);
    const result = [await decrypt(funded), await decrypt(paid)] as const;
    await s.verify();
    return result;
  }
  check(
    confirm(
      row.state === "refundable"
        ? "Refund this expired allocation?"
        : "Claim accrued tokens for this allocation?",
    ),
    "Cancelled.",
  );
  await s.verify();
  return s.wallet.writeContract({
    ...s.base,
    account: s.account,
    functionName: "claim",
    args: [row.key, i],
  });
}
