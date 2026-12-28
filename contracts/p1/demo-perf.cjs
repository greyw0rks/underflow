const { chromium } = require("../../.local/p1-tools/node_modules/playwright");
(async () => {
  const b = await chromium.launch();
  try {
    for (let n = 0; n < 3; n++) {
      const p = await b.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      const c = await p.context().newCDPSession(p);
      await c.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await p.addInitScript(() => {
        window.scores = { lcp: 0, long: 0, blocking: 0 };
        new PerformanceObserver((list) => {
          for (const e of list.getEntries())
            window.scores.lcp = Math.round(e.startTime);
        }).observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            window.scores.long = Math.max(
              window.scores.long,
              Math.round(e.duration),
            );
            window.scores.blocking += Math.round(e.duration - 50);
          }
        }).observe({ type: "longtask", buffered: true });
      });
      await p.goto("http://127.0.0.1:3088/app/demo", {
        waitUntil: "load",
        timeout: 90000,
      });
      await p.waitForTimeout(4500);
      console.log(
        await p.evaluate(() => ({
          ...window.scores,
          resources: performance.getEntriesByType("resource").length,
          bytes: performance
            .getEntriesByType("resource")
            .reduce((s, e) => s + e.transferSize, 0),
          links: document.links.length,
        })),
      );
      await p.close();
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
