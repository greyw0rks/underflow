// Exercise public lookups on Render. Inject only read-only RPC methods, never a signer.
const assert = require("node:assert/strict");
const { chromium } = require("../../.local/p1-tools/node_modules/playwright");
const { createPublicClient, http } = require("viem");
const { bscTestnet } = require("viem/chains");
const evidence = require("./treasury-validation.json");
const chain = createPublicClient({
  chain: bscTestnet,
  transport: http(process.env.BSC_TESTNET_RPC_URL),
});
async function check() {
  assert.equal(await chain.getChainId(), 97);
  const browser = await chromium.launch({ timeout: 120000 });
  try {
    for (const [i, key] of evidence.keys.entries()) {
      const width = i ? 1440 : 360;
      const page = await browser.newPage({ viewport: { width, height: 860 } });
      page.setDefaultTimeout(90000);
      const rejected = [];
      await page.exposeFunction("readOnly", async ({ method, params }) => {
        if (["eth_requestAccounts", "eth_accounts"].includes(method))
          return [i ? evidence.sponsor : evidence.recipient];
        if (
          !["eth_chainId", "eth_call", "eth_getBlockByNumber"].includes(method)
        ) {
          rejected.push(method);
          throw Error("Read only");
        }
        if (method === "eth_call")
          assert.equal(
            params[0].to.toLowerCase(),
            evidence.vault.toLowerCase(),
          );
        return chain.request({ method, params });
      });
      await page.addInitScript(() => {
        window.ethereum = {
          request: (args) => window.readOnly(args),
          on() {},
          removeListener() {},
        };
      });
      await page.goto(
        "https://underflow-g9jg.onrender.com/app/treasury?key=" + key,
        { waitUntil: "domcontentloaded" },
      );
      await page
        .getByRole("button", { name: "Connect and check payroll" })
        .click();
      await page
        .getByRole("heading", {
          name: i ? /refundable.*0\/2 votes/i : /activated.*2\/2 votes/i,
        })
        .waitFor();
      const button = (name) => page.getByRole("button", { name, exact: true });
      await button(i ? "Refund" : "Claim accrued").waitFor();
      assert.equal(await button(i ? "Claim accrued" : "Refund").count(), 0);
      assert(await button("Reveal totals").isVisible());
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      assert.deepEqual(rejected, []);
      console.log(
        "PASS",
        width,
        i ? "expired sponsor" : "activated recipient",
        "live chain read, no signatures or transactions",
      );
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
check().catch((e) => {
  console.error(
    "Treasury UI",
    e.name,
    e.stack?.split("\n").find((s) => s.includes("treasury-ui.cjs")),
  );
  process.exitCode = 1;
});
