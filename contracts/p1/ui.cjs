const { chromium } = require("../../.local/p1-tools/node_modules/playwright");
const axe = require("../../.local/p1-tools/node_modules/axe-core");
const fs = require("node:fs");
const origin = process.env.UNDERFLOW_ORIGIN || "http://127.0.0.1:3088";
(async () => {
  const b = await chromium.launch();
  try {
    const results = [];
    for (const width of process.env.QUICK ? [390] : [320, 390, 1024, 1440]) {
      const p = await b.newPage({
        viewport: { width, height: 860 },
        reducedMotion: "reduce",
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.name));
      for (const path of [
        "/",
        "/app",
        "/app/team",
        "/app/streams",
        "/app/streams/new",
        "/app/streams/new?preset=vesting",
        "/app/streams/new?preset=payroll",
        "/app/streams/new?preset=grants",
        "/app/streams/new?preset=recurring",
        "/app/streams/new?preset=batch",
        "/app/streams/4",
        "/app/activity",
        "/app/assets",
        "/app/insights",
        "/app/settings",
        "/app/launch",
        "/docs",
        "/privacy",
        "/security",
        "/app/demo",
      ]) {
        const res = await p.goto(origin + path, {
          waitUntil: "domcontentloaded",
          timeout: 90000,
        });
        await p.waitForTimeout(500);
        await p.evaluate(() => document.fonts.ready);
        const row = await p.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - innerWidth,
          load: Math.round(
            performance.getEntriesByType("navigation")[0]
              .domContentLoadedEventEnd,
          ),
          paint: performance.getEntriesByName("first-contentful-paint")[0]
            ?.startTime,
        }));
        if (width === 390 || width === 1440) {
          await p.addScriptTag({ content: axe.source });
          row.issues = await p.evaluate(async () =>
            (
              await axe.run(document, {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => [
              v.id,
              v.impact,
              v.nodes.map((n) => [
                n.target.join(" "),
                n.failureSummary.slice(-170),
              ]),
            ]),
          );
        }
        await p.keyboard.press("Tab");
        row.tab = await p.evaluate(
          () => document.activeElement !== document.body,
        );
        row.errors = errors.splice(0);
        Object.assign(row, { path, width, status: res.status() });
        results.push(row);
        fs.writeFileSync(".local/p1-ui.json", JSON.stringify(results, null, 2));
        console.log(
          width,
          path,
          row.overflow,
          row.load,
          row.issues?.map((i) => i[0]).join(","),
          row.tab,
        );
      }
      await p.close();
    }
    if (
      results.some(
        (r) =>
          r.status !== 200 ||
          r.overflow > 1 ||
          !r.tab ||
          r.errors.length ||
          r.issues?.length,
      )
    )
      process.exitCode = 1;
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 200));
  process.exitCode = 1;
});
