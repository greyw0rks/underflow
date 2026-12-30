import {
  createPublicClient,
  http,
  parseAbi,
  type Hex,
  type Address,
} from "viem";
import { bscTestnet } from "viem/chains";
const client = createPublicClient({
  chain: bscTestnet,
  transport: http(process.env.BSC_TESTNET_RPC_URL, {
    timeout: 7000,
    retryCount: 0,
  }),
});
const abi = parseAbi([
  "function isValidSignature(bytes32,bytes) view returns(bytes4)",
]);
// Restrict this path to an already deployed account, including on session reuse.
export async function validContract(
  address: Address,
  hash: Hex,
  signature: Hex,
) {
  try {
    if ((await client.getChainId()) !== 97) return false;
    const blockNumber = await client.getBlockNumber({ cacheTime: 0 });
    if (!(await client.getCode({ address, blockNumber }))) return false;
    return (
      (await client.readContract({
        address,
        abi,
        blockNumber,
        functionName: "isValidSignature",
        args: [hash, signature],
      })) === "0x1626ba7e"
    );
  } catch {
    return false;
  }
}
