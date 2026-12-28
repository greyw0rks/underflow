const { chromium } = require("../../.local/p1-tools/node_modules/playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch();
  try {
    for (const route of ["/", "/app/streams/new", "/app/launch", "/app/demo"]) {
      const p = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      const cdp = await p.context().newCDPSession(p);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await p.addInitScript(() => {
        window.metrics = { cls: 0, lcp: 0, long: 0 };
        for (const type of [
          "largest-contentful-paint",
          "layout-shift",
          "longtask",
        ])
          new PerformanceObserver((list) => {
            for (const item of list.getEntries()) {
              if (type === "layout-shift" && !item.hadRecentInput)
                window.metrics.cls += item.value;
              if (type === "largest-contentful-paint")
                window.metrics.lcp = Math.round(item.startTime);
              if (type === "longtask")
                window.metrics.long = Math.max(
                  window.metrics.long,
                  Math.round(item.duration),
                );
            }
          }).observe({ type, buffered: true });
      });
      await p.goto(
        (process.env.UNDERFLOW_ORIGIN || "http://127.0.0.1:3088") + route,
        { waitUntil: "load", timeout: 90000 },
      );
      await p.waitForTimeout(3500);
      const metrics = await p.evaluate(() => window.metrics);
      const focus = new Set();
      for (let i = 0; i < 12; i++) {
        await p.keyboard.press("Tab");
        const label = await p.evaluate(() => {
          const a = document.activeElement;
          return a === document.body
            ? ""
            : (
                a.getAttribute("aria-label") ||
                a.labels?.[0]?.innerText ||
                a.innerText ||
                a.title ||
                a.getAttribute("placeholder") ||
                ""
              )
                .trim()
                .slice(0, 60);
        });
        if (label) focus.add(label);
      }
      console.log(route, metrics, "distinct named stops", focus.size);
      assert(focus.size >= 3);
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
