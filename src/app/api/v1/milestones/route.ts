import { createPublicClient, http, zeroAddress } from "viem";
import { bscTestnet } from "viem/chains";
import { vaultAddress, vaultAbi } from "../../../../../sdk/vault";
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const reply = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (!id || !/^[1-9]\d{0,75}$/.test(id))
    return reply({ error: "Invalid award ID" }, 400);
  try {
    const c = createPublicClient({
      chain: bscTestnet,
      transport: http(process.env.BSC_TESTNET_RPC_URL, {
        retryCount: 0,
        timeout: 8000,
      }),
    });
    if ((await c.getChainId()) !== 97) throw Error();
    const block = await c.getBlock();
    const [sponsor, recipient, expires, quorum, approvals, terms] =
      await c.readContract({
        address: vaultAddress,
        abi: vaultAbi,
        functionName: "awards",
        args: [BigInt(id)],
        blockNumber: block.number,
      });
    if (sponsor === zeroAddress)
      return reply({ error: "Unknown milestone" }, 404);
    return reply({
      version: 1,
      chainId: 97,
      vault: vaultAddress,
      id,
      sponsor,
      recipient,
      deadline: Number(expires),
      quorum,
      approvals,
      terms,
      block: String(block.number),
      state:
        approvals >= quorum
          ? "approved"
          : block.timestamp >= expires
            ? "expired"
            : "pending",
    });
  } catch {
    return reply({ error: "Chain unavailable" }, 503);
  }
}
