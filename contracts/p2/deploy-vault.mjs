// One deployment per checkout. Never read the signing key during estimation.
import {
  getAddress,
  createPublicClient,
  createWalletClient,
  http,
  encodeDeployData,
  getContractAddress,
  formatEther,
} from "viem";
import { bscTestnet } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const treasury = process.argv.includes("--treasury");
const title = treasury ? "TeamTreasury" : "MilestoneVault";
const recordPath = treasury
  ? "contracts/p2/treasury-deployment.json"
  : "contracts/p2/milestone-deployment.json";
const artifact = JSON.parse(readFileSync(".local/" + title + ".json", "utf8"));
const token = process.env.NEXT_PUBLIC_ERC7984_ADDRESS;
assert.equal(token, "0xbD875FBC6048461f703691793049Da082CeF9e78");
const sender = treasury
  ? "0xfD00768361c2049EdD40fF587967f3980E76BA4C"
  : "0x67190F7005cAc5E435725cdCc56e0E318590c167";
const opts = {
  chain: bscTestnet,
  transport: http(process.env.BSC_TESTNET_RPC_URL),
};
const c = createPublicClient(opts);
assert.equal(await c.getChainId(), 97);
const marker = treasury ? ".local/treasury.hash" : ".local/milestone.hash";
const data = encodeDeployData({ ...artifact, args: [token] });
let hash;
if (!existsSync(marker) && !existsSync(recordPath)) {
  assert(!existsSync(recordPath));
  const nonce = await c.getTransactionCount({
    address: sender,
    blockTag: "pending",
  });
  assert.equal(
    nonce,
    await c.getTransactionCount({ address: sender, blockTag: "latest" }),
  );
  const gas = ((await c.estimateGas({ account: sender, data })) * 12n) / 10n;
  const gasPrice = await c.getGasPrice();
  const balance = await c.getBalance({ address: sender });
  console.log(
    "balance",
    formatEther(balance),
    "maximum",
    formatEther(gas * gasPrice),
    "gas",
    String(gas),
    "address",
    getContractAddress({ from: sender, nonce: BigInt(nonce) }),
  );
  assert(gas * gasPrice < 500000000000000n && balance > gas * gasPrice);
  if (!process.argv.includes("--broadcast")) process.exit();
  const account = privateKeyToAccount(
    readFileSync(
      treasury ? ".local/flow-owner.key" : ".local/deployer.key",
      "utf8",
    ).trim(),
  );
  assert.equal(account.address, sender);
  const serialized = await account.signTransaction({
    data,
    gas,
    gasPrice,
    nonce,
    type: "legacy",
    chainId: 97,
  });
  const { keccak256 } = await import("viem");
  hash = keccak256(serialized);
  writeFileSync(marker, hash, { flag: "wx" });
  assert.equal(
    await c.sendRawTransaction({ serializedTransaction: serialized }),
    hash,
  );
} else
  hash = existsSync(marker)
    ? readFileSync(marker, "utf8").trim()
    : JSON.parse(readFileSync(recordPath, "utf8")).hash;
console.log(hash);
const receipt = await c.waitForTransactionReceipt({ hash, confirmations: 3 });
assert.equal(receipt.status, "success");
const address = getAddress(receipt.contractAddress);
const tx = await c.getTransaction({ hash });
assert.equal(tx.input, data);
assert.equal(getAddress(tx.from), sender);
assert.equal(
  await c.readContract({ address, abi: artifact.abi, functionName: "asset" }),
  token,
);
assert(await c.getCode({ address }));
const record = {
  chain: 97,
  address,
  token,
  hash,
  block: Number(receipt.blockNumber),
};
console.log(record, formatEther(receipt.gasUsed * receipt.effectiveGasPrice));
writeFileSync(recordPath, JSON.stringify(record, null, 2) + "\n");
