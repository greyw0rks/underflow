const { chromium } = require("../../.local/p1-tools/node_modules/playwright");
const assert = require("node:assert/strict");
const origin = process.env.UNDERFLOW_ORIGIN || "http://127.0.0.1:3093";
(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [360, 1440]) {
      const p = await browser.newPage({ viewport: { width, height: 850 } });
      p.setDefaultTimeout(15000);
      const requests = [];
      p.on("request", (r) => {
        if (new URL(r.url()).pathname.startsWith("/api/"))
          requests.push(new URL(r.url()).pathname);
      });
      const press = (name) =>
        p.getByRole("button", { name, exact: true }).click();
      const check = async (label) => {
        await p
          .getByRole("group", { name: "Data source" })
          .getByText(label, { exact: true })
          .waitFor();
        assert.equal(
          await p.locator(".uf-mode [aria-current]").innerText(),
          label,
        );
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          p.url(),
        );
      };
      await p.goto(origin + "/demo/compact", { waitUntil: "domcontentloaded" });
      await check("Demo data");
      await press("Skip tour");
      await press("Show tour");
      await press("Next · Employee →");
      await press("Reveal earnings");
      await press("Withdraw 250");
      await press("Next · Finance →");
      await press("Grant 042 · 15 min");
      await press("Next · Auditor →");
      await p.getByText("Read only", { exact: true }).waitFor();
      assert.equal(await p.locator(".ledger").getByText("Denied").count(), 1);
      await press("Back");
      await press("Revoke 042");
      await press("Auditor");
      await p.getByText("Access denied", { exact: true }).waitFor();
      await p.getByRole("link", { name: "Finish tour →" }).click();
      await p.waitForURL(origin + "/app/demo");
      await check("Demo data");
      assert.deepEqual(requests, []);
      const switchTo = (name) =>
        p
          .getByRole("group", { name: "Data source" })
          .getByRole("link", { name })
          .click();
      await switchTo("BSC testnet");
      await p.waitForURL(origin + "/app");
      await check("BSC testnet");
      await p.waitForRequest(/\/api\/live/, { timeout: 5000 }).catch(() => {});
      assert(requests.includes("/api/live"), JSON.stringify(requests));
      await switchTo("Demo data");
      await p.waitForURL(origin + "/app/demo");
      await check("Demo data");
      await p.goto(origin + "/app/streams/new?preset=batch");
      await check("BSC testnet");
      assert.equal(
        await p.locator(".uf-mode a").first().getAttribute("href"),
        "/app/demo",
      );
      await p.goto(origin + "/app/demo/streams");
      await check("Demo data");
      await switchTo("BSC testnet");
      await p.waitForURL(origin + "/app/streams");
      await check("BSC testnet");
      await p.close();
      console.log(
        "PASS",
        width,
        "tour, revocation, API isolation and mode switching",
      );
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
