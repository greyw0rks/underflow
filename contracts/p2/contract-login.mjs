// Disposable local chain only. The contract checks a 66-byte owner signature and can revoke it.
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  createWalletClient,
  http,
  publicActions,
  getAddress,
  concatHex,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { bscTestnet } from "viem/chains";
import solc from "solc";
const { chromium } = createRequire(import.meta.url)(
  "../../.local/p1-tools/node_modules/playwright",
);
const url = "http://127.0.0.1:3090";
assert.equal(process.env.BSC_TESTNET_RPC_URL, url);
assert.equal(process.env.TEAM_ORIGIN, "http://127.0.0.1:3089");
const source = `pragma solidity ^0.8.28;
contract SessionFixture {
 address immutable owner;
 bool active=true;
 constructor(address a){owner=a;}
 function revoke() external {active=false;}
 function isValidSignature(bytes32 hash, bytes calldata signature) external view returns(bytes4){
  if(!active || signature.length!=66 || signature[0]!=0x01)return 0xffffffff;
  address recovered=ecrecover(hash,uint8(signature[65]),bytes32(signature[1:33]),bytes32(signature[33:65]));
  if(recovered==owner)return 0x1626ba7e;
  return 0xffffffff;
 }
}`;
const out = JSON.parse(
  solc.compile(
    JSON.stringify({
      language: "Solidity",
      sources: { "Session.sol": { content: source } },
      settings: {
        evmVersion: "cancun",
        outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
      },
    }),
  ),
);
const { abi, evm } = out.contracts["Session.sol"].SessionFixture;
const proc = spawn(
  "anvil",
  ["--host", "127.0.0.1", "--port", "3090", "--chain-id", "97", "--silent"],
  { stdio: "ignore" },
);
let browser;
try {
  const wallet = createWalletClient({
    chain: bscTestnet,
    transport: http(url),
  }).extend(publicActions);
  await new Promise((ok, fail) => {
    proc.once("error", fail);
    proc.once("exit", () => fail(Error("Anvil exited")));
    setTimeout(ok, 1800);
  });
  assert.equal(await wallet.getChainId(), 97);
  const [account] = await wallet.getAddresses();
  const owner = privateKeyToAccount(generatePrivateKey());
  const hash = await wallet.deployContract({
    account,
    abi,
    bytecode: "0x" + evm.bytecode.object,
    args: [owner.address],
  });
  const address = getAddress(
    (await wallet.waitForTransactionReceipt({ hash })).contractAddress,
  );
  browser = await chromium.launch({ timeout: 90000 });
  const page = await browser.newPage();
  page.setDefaultTimeout(60000);
  await page.exposeFunction("fixtureWallet", async ({ method, params }) => {
    if (method === "eth_accounts" || method === "eth_requestAccounts")
      return [address];
    if (method === "eth_chainId") return "0x61";
    if (method === "personal_sign") {
      assert.equal(getAddress(params[1]), address);
      return concatHex([
        "0x01",
        await owner.signMessage({ message: { raw: params[0] } }),
      ]);
    }
    throw Error("Unexpected wallet method");
  });
  await page.addInitScript(() => {
    window.ethereum = {
      request: window.fixtureWallet,
      on() {},
      removeListener() {},
    };
  });
  await page.goto(process.env.TEAM_ORIGIN + "/app/team");
  await page.getByRole("button", { name: "Sign in to Teams" }).click();
  await page.getByLabel("Team name").waitFor();
  const session = () =>
    page.evaluate(async (wallet) => {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "list", wallet }),
      });
      return res.status;
    }, address);
  assert.equal(await session(), 200);
  const revoke = await wallet.writeContract({
    account,
    abi,
    address,
    functionName: "revoke",
  });
  await wallet.waitForTransactionReceipt({ hash: revoke });
  assert.equal(await session(), 401);
  assert.equal(await session(), 401);
  console.log(
    "PASS dashboard ERC-1271 contract, non-EOA signature, revoked authorization and session invalidation",
  );
} finally {
  await browser?.close();
  proc.kill();
}
