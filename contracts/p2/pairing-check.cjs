// Disposable browser profiles. Do not print or persist pairing credentials.
const { chromium } = require("../../.local/p1-tools/node_modules/playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ timeout: 90000 });
  let failures = 0;
  try {
    for (const origin of [
      "https://underflow-g9jg.onrender.com",
      "https://underflow.questn.uno",
    ]) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
      });
      page.setDefaultTimeout(45000);
      let stage = "load",
        relay = false;
      page.on("websocket", (socket) => {
        const host = new URL(socket.url()).hostname;
        if (
          ["relay.walletconnect.org", "relay.walletconnect.com"].includes(host)
        )
          socket.on("framereceived", () => {
            relay = true;
          });
      });
      try {
        await page.goto(origin + "/app/team", {
          timeout: 85000,
          waitUntil: "domcontentloaded",
        });
        assert.equal(new URL(page.url()).origin, origin);
        stage = "connect";
        await page
          .getByRole("button", { name: "Connect wallet", exact: true })
          .first()
          .click();
        const dialog = page.getByRole("dialog");
        stage = "WalletConnect enabled";
        await dialog
          .getByRole("button", { name: "WalletConnect", exact: true })
          .click();
        stage = "QR";
        await dialog.getByAltText("WalletConnect pairing QR code").waitFor();
        stage = "same-device link";
        const href = await dialog
          .getByRole("link", { name: "Open wallet on this device" })
          .getAttribute("href");
        if (!href?.startsWith("wc:") || !href.includes("@2?")) throw Error();
        stage = "relay";
        for (let i = 0; i < 100 && !relay; i++)
          await new Promise((resolve) => setTimeout(resolve, 100));
        assert(relay);
        stage = "cancel";
        await dialog
          .getByRole("button", { name: "Cancel", exact: true })
          .click();
        await dialog.waitFor({ state: "hidden" });
        console.log(
          "PASS",
          origin,
          "WalletConnect relay, QR, mobile link and cancel",
        );
      } catch {
        console.error("FAIL", origin, stage);
        failures++;
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  if (failures) process.exitCode = 1;
})().catch(() => {
  console.error("Browser check unavailable");
  process.exitCode = 1;
});
