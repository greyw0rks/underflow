// Exercise the production client with a public test address and read-only RPC.
const { chromium } = require("../../.local/p1-tools/node_modules/playwright");
const assert = require("node:assert/strict");
const origin = process.env.UNDERFLOW_ORIGIN || "http://127.0.0.1:3088";
const testSender = "0x67190F7005cAc5E435725cdCc56e0E318590c167";
const v2 = "0xe2ba6f6dc8b92ee20467455e0753678acb4d05b2";
const next = "0x49fc14e6c905dad517d6eb770e14b7e316410b92";
(async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(90000);
    await p.exposeFunction("testRpc", async ({ method, params }) => {
      if (method === "eth_accounts" || method === "eth_requestAccounts")
        return [testSender];
      if (method === "eth_chainId") return "0x61";
      assert(
        [
          "eth_call",
          "eth_getBalance",
          "eth_getBlockByNumber",
          "eth_blockNumber",
          "eth_getCode",
        ].includes(method),
      );
      const r = await fetch(process.env.BSC_TESTNET_RPC_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      const j = await r.json();
      if (j.error) throw Error("Read failed");
      return j.result;
    });
    await p.addInitScript(() => {
      window.ethereum = {
        on() {},
        removeListener() {},
        request: (args) => window.testRpc(args),
      };
    });
    for (const [id, address, local] of [
      [3, v2, 1],
      [4, v2, 2],
      [5, next, 1],
    ]) {
      await p.goto(origin + "/app/streams/" + id, {
        waitUntil: "domcontentloaded",
      });
      const href = await p
        .getByText("View stream NFT", { exact: false })
        .getAttribute("href");
      assert.equal(
        href.toLowerCase(),
        "https://testnet.bscscan.com/nft/" + address + "/" + local,
      );
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        true,
      );
    }
    await p.goto(origin + "/app/insights", { waitUntil: "domcontentloaded" });
    const select = p.getByLabel("Report escrow");
    await select.waitFor();
    for (const [contract, id] of [
      [next, 5],
      [v2, 3],
      [next, 5],
    ]) {
      const value = await select
        .locator("option")
        .evaluateAll(
          (opts, c) => opts.find((o) => o.value.toLowerCase() === c).value,
          contract,
        );
      await select.selectOption(value);
      const summary = p
        .locator(".audit-panel details:has(fieldset) summary")
        .first();
      await summary.click();
      const row = p
        .getByText("Payment #1 · Stream #" + id, { exact: false })
        .first();
      await row.waitFor();
      assert.equal(await row.locator("input").isChecked(), false);
      await row.locator("input").check();
    }
    console.log(
      "PASS mobile Next/V2 NFT targets and payment #1 selection isolation",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 230));
  process.exitCode = 1;
});
