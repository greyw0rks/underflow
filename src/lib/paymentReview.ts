import { session, WalletNotice } from "./wallet";
import { getAddress, parseAbi, parseUnits } from "viem";
import { localId, nextEscrow } from "./deployments";
import { teamPlan, type Draft } from "./teamPlan";
import { permit } from "./treasury";

// Only the sending wallet can inspect this whole group. No decrypted results leave the browser.
export async function paymentReview(
  account: string,
  group: { draft: Draft; created: string; streams: string[] },
) {
  const s = await session();
  const check = async () => {
    if (
      document.hidden ||
      s.account !== account ||
      (await s.wallet.getAddresses())[0] !== account ||
      (await s.client.getChainId()) !== 97
    )
      throw new WalletNotice("Reconnect the sending wallet on BSC testnet.");
  };
  await check();
  const rows = teamPlan(
    group.draft,
    account,
    Math.floor(Date.parse(group.created) / 1000),
  ).openings;
  if (
    rows.length !== group.streams.length ||
    !confirm(
      "Sign a one-day permit to compare private deposits and cumulative payouts in this browser?",
    )
  )
    throw new WalletNotice("Verification cancelled.");
  const { decrypt } = await permit(s, nextEscrow);
  const block = await s.client.getBlock();
  const results = [];
  for (const [i, stream] of group.streams.entries()) {
    const [maker, , , , , , funded, paid] = await s.client.readContract({
      address: nextEscrow,
      abi: parseAbi([
        "function streams(uint256) view returns(address,uint64,uint64,uint64,uint64,uint8,bytes32,bytes32)",
      ]),
      functionName: "streams",
      args: [localId(BigInt(stream))],
      blockNumber: block.number,
    });
    if (maker !== getAddress(account))
      throw new WalletNotice("Sending wallet mismatch.");
    const actual = await decrypt(funded),
      sent = await decrypt(paid);
    results.push(
      "#" +
        stream +
        " · " +
        (actual !== parseUnits(rows[i].amount, 6)
          ? "deposit mismatch"
          : sent === actual
            ? "fully paid"
            : sent === 0n
              ? "funded, no payout"
              : "funded, partial payout"),
    );
  }
  await check();
  return "Block " + block.number + " · " + results.join(" / ");
}
