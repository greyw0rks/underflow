// Exercise public lookups on Render. Inject only read-only RPC methods, never a signer.
const assert = require("node:assert/strict");
const { chromium } = require("../../.local/p1-tools/node_modules/playwright");
const { createPublicClient, http } = require("viem");
const { bscTestnet } = require("viem/chains");
const payroll = process.argv.includes("--payroll");
const evidence = payroll
  ? require("./treasury-payroll.json")
  : require("./treasury-validation.json");
const chain = createPublicClient({
  chain: bscTestnet,
  transport: http(process.env.BSC_TESTNET_RPC_URL),
});
async function check() {
  assert.equal(await chain.getChainId(), 97);
  const browser = await chromium.launch({ timeout: 120000 });
  try {
    const cases = payroll
      ? evidence.recipients.map((account) => ({
          account,
          key: evidence.keys[0],
          refund: false,
        }))
      : evidence.keys.map((key, i) => ({
          key,
          refund: i === 1,
          account: i ? evidence.sponsor : evidence.recipient,
        }));
    for (const [i, { key, account, refund }] of cases.entries()) {
      const width = i ? 1440 : 360;
      const page = await browser.newPage({ viewport: { width, height: 860 } });
      page.setDefaultTimeout(90000);
      const rejected = [];
      await page.exposeFunction("readOnly", async ({ method, params }) => {
        if (["eth_requestAccounts", "eth_accounts"].includes(method))
          return [account];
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
          name: refund ? /refundable.*0\/2 votes/i : /activated.*2\/2 votes/i,
        })
        .waitFor();
      const button = (name) => page.getByRole("button", { name, exact: true });
      await button(refund ? "Refund" : "Claim accrued").waitFor();
      assert.equal(
        await button(refund ? "Claim accrued" : "Refund").count(),
        0,
      );
      assert(await button("Reveal totals").isVisible());
      if (payroll) {
        const rows = page.locator("article.execution");
        assert.equal(await rows.count(), 2);
        for (const [j, recipient] of evidence.recipients.entries()) {
          assert((await rows.nth(j).innerText()).includes(recipient));
          for (const name of ["Claim accrued", "Reveal totals"]) {
            assert.equal(
              await rows
                .nth(j)
                .getByRole("button", { name, exact: true })
                .count(),
              Number(i === j),
            );
          }
        }
      }
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      assert.deepEqual(rejected, []);
      console.log(
        "PASS",
        width,
        refund ? "expired sponsor" : "activated recipient",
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
