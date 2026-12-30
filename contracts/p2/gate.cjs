const { chromium } = require("../../.local/p1-tools/node_modules/playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ timeout: 120000 });
  try {
    for (const width of [360, 1440]) {
      const p = await browser.newPage({ viewport: { width, height: 860 } });
      p.setDefaultTimeout(90000);
      await p.addInitScript(() => {
        let chain = "0x61",
          access = location.search.includes("connected=1");
        window.paymentCalls = [];
        window.ethereum = {
          on() {},
          removeListener() {},
          async request({ method, params }) {
            window.paymentCalls.push(method);
            if (method === "eth_chainId") return chain;
            if (method === "eth_requestAccounts") access = true;
            if (method === "eth_accounts" || method === "eth_requestAccounts")
              return access ? ["0x" + "11".repeat(20)] : [];
            if (method === "wallet_switchEthereumChain") {
              chain = params[0].chainId;
              return null;
            }
            throw Error(method);
          },
        };
        if (location.search.includes("preset=payroll")) {
          access = true;
          chain = "0x38";
        }
      });
      const origin = process.env.UNDERFLOW_ORIGIN;
      for (const preset of ["batch", "payroll"]) {
        await p.goto(origin + "/app/streams/new?preset=" + preset, {
          waitUntil: "domcontentloaded",
        });
        const gate = p.locator(".payment-gate");
        const action = gate.getByRole("button", {
          name: preset === "batch" ? "Connect wallet" : "Switch network",
          exact: true,
        });
        await action.waitFor();
        assert.equal(
          await p.getByText("Wallet compatibility", { exact: true }).count(),
          0,
        );
        assert(await gate.locator("fieldset[disabled][inert]").isVisible());
        assert(
          await gate
            .locator("fieldset")
            .evaluate((el) => getComputedStyle(el).filter.startsWith("blur(")),
        );
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await action.click();
        if (preset === "batch")
          await p.getByRole("button", { name: "Browser wallet" }).click();
        await p.locator(".payment-gate").waitFor({ state: "detached" });
        await p.getByLabel("Recipient", { exact: true }).waitFor();
        assert(await p.getByLabel("Recipient", { exact: true }).isEnabled());
        assert.equal(await gate.count(), 0);
        assert.equal(
          await p.getByText("Wallet compatibility", { exact: true }).count(),
          0,
        );
        const calls = await p.evaluate(() => window.paymentCalls);
        assert.equal(
          calls.includes("wallet_switchEthereumChain"),
          preset === "payroll",
        );
        assert(
          !calls.some((v) =>
            /sendCalls|sendTransaction|sign|Capabilities/.test(v),
          ),
        );
        console.log(
          "PASS",
          width,
          preset,
          "wallet gate, unlock and no unsolicited signing",
        );
      }
      await p.goto(origin + "/app/streams/new?preset=batch&connected=1", {
        waitUntil: "domcontentloaded",
      });
      await p.locator(".payment-gate").waitFor({ state: "detached" });
      await p.getByLabel("Recipient", { exact: true }).waitFor();
      assert(await p.getByLabel("Recipient", { exact: true }).isEnabled());
      assert.equal(await p.locator(".payment-gate").count(), 0);
      assert.equal(
        await p.getByText("Wallet compatibility", { exact: true }).count(),
        0,
      );
      assert(
        !(await p.evaluate(() =>
          window.paymentCalls.includes("eth_requestAccounts"),
        )),
      );
      console.log("PASS", width, "already connected on chain 97");
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
