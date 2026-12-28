import { createPublicClient, http, encodeDeployData } from "viem";
import { bscTestnet } from "viem/chains";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import artifact from "../.local/UnderflowNext.json" with { type: "json" };
const token = process.env.NEXT_PUBLIC_ERC7984_ADDRESS;
assert.equal(token, "0xbD875FBC6048461f703691793049Da082CeF9e78");
const opts = {
  chain: bscTestnet,
  transport: http(process.env.BSC_TESTNET_RPC_URL),
};
const c = createPublicClient(opts);
assert.equal(await c.getChainId(), 97);
const marker = ".local/next.hash";
const deployedHash =
  "0xfa8415ef3a4010f8ad144c6672a9eff05063bf43977f0c1055decf9cd917ff4a";
const data = encodeDeployData({ ...artifact, args: [token] });
// Re-check the published deployment even on a fresh clone. Never broadcast twice.
const hash = existsSync(marker)
  ? readFileSync(marker, "utf8").trim()
  : deployedHash;
assert.equal(hash, deployedHash);
console.log(hash);
const receipt = await c.waitForTransactionReceipt({ hash, confirmations: 3 });
assert.equal(receipt.status, "success");
const address = receipt.contractAddress;
const tx = await c.getTransaction({ hash });
assert.equal(tx.input, data);
assert.equal(
  address.toLowerCase(),
  "0x49fc14e6c905dad517d6eb770e14b7e316410b92",
);
assert.equal(
  await c.readContract({ address, abi: artifact.abi, functionName: "asset" }),
  token,
);
console.log("Next", address, receipt.blockNumber);
writeFileSync(".local/next.address", address);
