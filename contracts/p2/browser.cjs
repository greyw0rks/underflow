const { chromium } = require("../../.local/p1-tools/node_modules/playwright");
const { generatePrivateKey, privateKeyToAccount } = require("viem/accounts");
const assert = require("node:assert/strict");
(async () => {
  assert.equal(process.env.TEAM_ORIGIN, "http://127.0.0.1:3089");
  const browser = await chromium.launch({ timeout: 120000 });
  try {
    const p = await browser.newPage({ viewport: { width: 360, height: 812 } });
    p.setDefaultTimeout(90000);
    const a = privateKeyToAccount(generatePrivateKey());
    let connected = false;
    let writes = 0;
    await p.exposeFunction("testRpc", ({ method, params }) => {
      if (method === "eth_chainId") return "0x61";
      if (method === "eth_requestAccounts") connected = true;
      if (method === "eth_accounts" || method === "eth_requestAccounts")
        return connected ? [a.address] : [];
      if (method === "personal_sign")
        return a.signMessage({ message: { raw: params[0] } });
      if (method === "wallet_getCapabilities") return {};
      if (method === "wallet_sendCalls" || method === "eth_sendTransaction")
        writes++;
      throw Error(method);
    });
    await p.addInitScript(() => {
      window.ethereum = {
        request: window.testRpc,
        on() {},
        removeListener() {},
      };
    });
    await p.goto(process.env.TEAM_ORIGIN + "/app/team");
    const button = (name) =>
      p.getByRole("button", { name, exact: true }).last();
    await button("Connect wallet").click();
    assert.equal(
      await button("WalletConnect").isEnabled(),
      !!process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID,
    );
    await button("Browser wallet").click();
    await button("Sign in to Teams").click();
    await p.getByLabel("Team name").fill("Studio");
    await button("Create team").click();
    await p
      .getByLabel("Wallet address")
      .fill(privateKeyToAccount(generatePrivateKey()).address);
    await button("Invite wallet").click();
    await button("Withdraw invitation").waitFor();
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.reload();
    await button("History").click();
    await button("Access").click();
    await button("Load organization access").click();
    await p.getByLabel("Organization domain").fill("test.invalid");
    await button("Generate TXT record").click();
    await p.getByText("_underflow.test.invalid").waitFor();
    await p.getByLabel("Integration name").fill("Test client");
    await button("Create API key").click();
    await p.getByText(/^uf97_[a-f0-9]{64}$/).waitFor();
    await button("Hide key").click();
    p.once("dialog", (d) => d.accept());
    await button("Revoke key").click();
    await button("Revoke key").waitFor({ state: "detached" });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log(
      "PASS mobile access, DNS instructions, one-time key and revocation",
    );
    await button("Contacts").click();
    const contact = privateKeyToAccount(generatePrivateKey()).address;
    await p.getByLabel("Contact label").fill("Studio Test");
    await p.getByLabel("Contact wallet").fill(contact);
    await button("Save contact").click();
    await button("Remove contact").waitFor();
    await button("Approvals").click();
    await button("Load requests and limits").click();
    await p.getByLabel("Per plan · cUSDCMock").fill("10");
    await p.getByLabel("Daily · cUSDCMock").fill("25");
    p.once("dialog", (d) => d.accept());
    await button("Save policy").click();
    await p.getByText("New payment request").click();
    await p.getByLabel(/One wallet,amount/).fill(contact + ",1.345678");
    p.once("dialog", (d) => d.accept());
    await button("Request approval").click();
    await button("Review plan").click();
    await p.getByText(/1.345678 cUSDCMock/).waitFor();
    assert.equal(await button("Approve plan").count(), 0);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.getByText("Encrypted audit files").click();
    const auditPass = "disposable-test-secret";
    await p.getByLabel("Audit passphrase").fill(auditPass);
    await p.getByLabel("Confirm for export").fill(auditPass);
    const download = p.waitForEvent("download");
    await button("Export encrypted audit").click();
    const file = await download;
    const rawFile = require("node:fs").readFileSync(await file.path(), "utf8");
    assert(file.suggestedFilename().endsWith(".ufaudit"));
    assert(!rawFile.includes("review") && !rawFile.includes(a.address));
    const { decryptAudit } = await import("../../sdk/dist/audit.js");
    const data = await decryptAudit(rawFile, auditPass);
    assert(data.rows.some((r) => r.action === "review"));
    assert(!JSON.stringify(data).includes("1.345678"));
    await assert.rejects(decryptAudit(rawFile, "incorrect-passphrase"));
    await assert.rejects(
      decryptAudit(rawFile.slice(0, -12) + "AAAAAAAAAAAA", auditPass),
    );
    await p.getByLabel("Audit passphrase").fill(auditPass);
    await p.getByLabel("Open encrypted audit").setInputFiles({
      name: "test.ufaudit",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(rawFile),
    });
    await p.getByText(/Opened local audit/).waitFor();
    console.log(
      "PASS mobile policy, proposal, encrypted audit roundtrip, SDK, wrong passphrase and tampering",
    );
    await p.getByLabel("Automate payroll requests").check();
    await p.getByLabel(/One wallet,amount/).fill(contact + ",1.25");
    const when = new Date(Date.now() + 12 * 3600000);
    await p
      .getByLabel(/Local start/)
      .fill(
        new Date(+when - when.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16),
      );
    p.once("dialog", (d) => d.accept());
    await button("Schedule payroll").click();
    await button("Stop schedule").waitFor();
    await p.getByText(/Scheduled payroll ·/).waitFor();
    p.once("dialog", (d) => d.accept());
    await button("Stop schedule").click();
    await p.getByText("Payroll stopped.").waitFor();
    await p.getByText("Execution history & grants").click();
    await button("Load history").click();
    await p
      .locator(".execution")
      .filter({ hasText: "cancelled" })
      .first()
      .waitFor();
    await p.getByLabel("Show requests").selectOption("payroll");
    assert.equal(await p.locator(".execution").count(), 1);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log("PASS mobile payroll scheduling, stop, filtered history");
    await button("Reports").focus();
    await p.keyboard.press("Enter");
    await p.getByLabel("Report period").selectOption("7");
    await p.getByLabel("Request type").selectOption("payroll");
    await button("Run report").click();
    await p.locator(".tm-report .tm-bars").waitFor();
    assert.equal(await p.locator(".tm-bars li").count(), 7);
    assert.equal(await p.locator(".tm-stats dd").first().innerText(), "1");
    assert.equal(await p.locator(".tm-totals").count(), 0);
    await button("Show test-token totals").click();
    await p.locator(".tm-totals").waitFor();
    assert((await p.locator(".tm-totals").innerText()).includes("1.25"));
    await p.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        value: true,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
      delete document.hidden;
    });
    await p.locator(".tm-totals").waitFor({ state: "detached" });
    const reportDownload = p.waitForEvent("download");
    await button("Download counts CSV").click();
    const content = require("node:fs").readFileSync(
      await (await reportDownload).path(),
      "utf8",
    );
    assert.match(content, /Scheduled payroll,cancelled,1/);
    assert(!/1\.25|0x|Studio|1\.345678/.test(content));
    await p.getByLabel("Report period").selectOption("90");
    assert.equal(await p.locator(".tm-stats").count(), 0);
    await p.getByLabel("Request type").selectOption("all");
    await button("Run report").click();
    await p.locator(".tm-report .tm-bars").waitFor();
    assert.equal(await p.locator(".tm-stats dd").first().innerText(), "2");
    await p.addScriptTag({
      content: require("../../.local/p1-tools/node_modules/axe-core").source,
    });
    const scan = () =>
      p.evaluate(async () =>
        (
          await axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
            },
          })
        ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
      );
    for (const width of [320, 390, 1440]) {
      await p.setViewportSize({ width, height: 860 });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "report overflow " + width,
      );
      assert(
        await p.evaluate(() =>
          [
            ...document.querySelectorAll(
              ".tm-tabs button,.tm-report button,.tm-report select",
            ),
          ].every((n) => n.getBoundingClientRect().height >= 44),
        ),
      );
      assert.deepEqual(await scan(), []);
    }
    await p.setViewportSize({ width: 360, height: 812 });
    console.log(
      "PASS signed-in Reports keyboard, totals concealment, CSV, mobile targets, overflow and axe",
    );
    for (const section of [
      "Members",
      "Approvals",
      "Access",
      "Contacts",
      "History",
      "Streams",
      "Notifications",
    ]) {
      await button(section).click();
      assert.deepEqual(await scan(), [], section + " accessibility");
    }
    console.log("PASS mobile accessibility across all signed-in team sections");
    await p.getByText("No notifications yet.").waitFor();
    await p.getByRole("link", { name: /Personal payroll/ }).click();
    await p.getByText("Use a team contact").click();
    await p.getByLabel("Team directory").selectOption({ label: "Studio" });
    await p.getByLabel("Choose contact").selectOption(contact);
    assert.equal(
      await p.getByLabel("Recipient", { exact: true }).inputValue(),
      contact,
    );
    await p.getByLabel("cUSDCMock amount").fill("1.23");
    await button("Add recipient").click();
    await p.getByText("0 of 1 opened").waitFor();
    const csv =
      "recipient,amount\n" +
      privateKeyToAccount(generatePrivateKey()).address +
      ",2";
    await p.locator('input[accept*="csv"]').setInputFiles({
      name: "run.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv),
    });
    await p.getByText("0 of 2 opened").waitFor();
    await button("Review amounts").click();
    await p.getByText(/Total · 3.23 cUSDCMock/).waitFor();
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const pass = "local test passphrase only";
    const unlock = p.getByLabel("Draft passphrase");
    const vault = p.getByText("Encrypted draft & recovery", { exact: true });
    await vault.click();
    await unlock.fill(pass);
    await button("Save encrypted draft").click();
    await p.getByText(/Saved. Save edits/).waitFor();
    const downloaded = p.waitForEvent("download");
    await button("Download saved backup").click();
    const backup = require("node:fs").readFileSync(
      await (await downloaded).path(),
      "utf8",
    );
    assert(
      backup.startsWith("uf1.") &&
        !backup.includes(contact) &&
        !backup.includes("1.23"),
    );
    await p.reload();
    await vault.click();
    await unlock.fill("wrong passphrase");
    await button("Restore draft").click();
    await p.getByText(/Cannot unlock/).waitFor();
    await unlock.fill(pass);
    p.once("dialog", (d) => d.accept());
    await button("Restore draft").click();
    await p.getByText("0 of 2 opened").waitFor();
    const { draftKey, seal, unseal } = await import("../../sdk/envelope.ts");
    const context = await p.evaluate(() =>
      Object.keys(localStorage).find((k) => k.includes(":payroll:")),
    );
    const { value } = await unseal(context, pass, backup);
    const interrupted = await seal(context, await draftKey(pass), {
      ...value,
      unknown: true,
    });
    async function restoreFile(raw) {
      await unlock.fill(pass);
      p.once("dialog", (d) => d.accept());
      await p.getByLabel("Import encrypted backup").setInputFiles({
        name: "test.ufdraft",
        mimeType: "application/octet-stream",
        buffer: Buffer.from(raw),
      });
    }
    await restoreFile(interrupted);
    await button("Resolve interruption").waitFor();
    assert(await button("Create stream").isDisabled());
    await restoreFile(backup);
    await p.getByText("0 of 2 opened").waitFor();
    assert.equal(writes, 0);
    console.log(
      "PASS encrypted backup, reload, wrong passphrase, interrupted queue, import without wallet writes",
    );
    p.once("dialog", (d) => d.accept());
    await button("Clear queue").click();
    await p.getByRole("link", { name: "Vesting", exact: true }).click();
    await button("365 days").click();
    await p.getByLabel(/Local start/).fill("2040-01-01T12:00");
    await p.getByText(/Linear unlock/).waitFor();
    for (const check of ["Pausable", "Cancelable", "Transferable"]) {
      const box = p.getByLabel(check);
      assert((await box.isDisabled()) && !(await box.isChecked()));
    }
    await button("Add vesting cliff").click();
    await p.getByLabel("Recipient", { exact: true }).fill(contact);
    await p.getByLabel("cUSDCMock amount").fill("10");
    await button("Add recipient").click();
    await p.getByLabel(/Cliff date/).fill("2040-06-01T12:00");
    await button("Review schedule").click();
    await button("Review allocations").click();
    await p.getByText(/Cliff · Next/).waitFor();
    await p.getByText(/Remainder · Queued/).waitFor();
    await p.getByText(/Total · 10 cUSDCMock/).waitFor();
    await p.goto(process.env.TEAM_ORIGIN + "/app/streams/new?preset=grants");
    await button("Add milestones").click();
    await p.getByLabel("Milestone 1", { exact: true }).fill("Design");
    await p.getByLabel("Milestone 2", { exact: true }).fill("Delivery");
    await p.getByLabel("Recipient", { exact: true }).fill(contact);
    await p.getByLabel("cUSDCMock amount").fill("2.5");
    await button("Add recipient").click();
    await button("Review schedule").click();
    await button("Confirm milestone and fund").waitFor();
    assert.equal(await button("Batch next 2").count(), 0);
    await vault.click();
    await unlock.fill(pass);
    await button("Save encrypted draft").click();
    await p.getByText(/Saved. Save edits/).waitFor();
    await p.reload();
    await vault.click();
    await unlock.fill(pass);
    p.once("dialog", (d) => d.accept());
    await button("Restore draft").click();
    await p.getByText(/Delivery · Queued/).waitFor();
    assert.equal(writes, 0);
    console.log("PASS locked cliff schedule and milestone recovery");
    console.log(
      "PASS shared address selection, payroll queue, CSV, preview and locked vesting",
    );
    await p.goto(process.env.TEAM_ORIGIN + "/app/team");
    for (const preset of ["grants", "recurring", "batch"]) {
      await p.goto(
        process.env.TEAM_ORIGIN + "/app/streams/new?preset=" + preset,
      );
      await p.getByLabel("Recipient", { exact: true }).fill(contact);
      await p.getByLabel(/cUSDCMock/).fill("2.5");
      await button("Add recipient").click();
      if (preset === "recurring")
        await p.getByLabel(/Local start/).fill("2040-02-01T12:00");
      if (preset === "batch")
        await p.locator('input[accept*="csv"]').setInputFiles({
          name: "run.csv",
          mimeType: "text/csv",
          buffer: Buffer.from(csv),
        });
      await button("Review schedule").click();
      await button("Review allocations").click();
      await p
        .getByText(
          "Total · " +
            (preset === "recurring"
              ? "5"
              : preset === "batch"
                ? "4.5"
                : "2.5") +
            " cUSDCMock",
        )
        .waitFor();
      if (preset === "batch") {
        await button("Batch next 2").click();
        await p.getByText(/does not report atomic batching/).waitFor();
      }
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      p.once("dialog", (d) => d.accept());
      await button("Discard plan").click();
    }
    await p.addInitScript(() => {
      const provider = {
        request: async ({ method, params }) => {
          if (method === "eth_accounts") return ["0x" + "11".repeat(20)];
          if (method === "eth_chainId") return "0x61";
          if (method === "wallet_getCapabilities") {
            if (params.length === 2) throw { code: -32602 };
            return { "0x0": { atomic: { status: "supported" } } };
          }
          throw Error(method);
        },
        on() {},
        removeListener() {},
      };
      // Simulate a named provider alongside a different browser default.
      window.metaRequests = [];
      const meta = {
        ...provider,
        request: async (req) => {
          window.metaRequests.push(req);
          if (req.method !== "wallet_getCapabilities")
            return provider.request(req);
          const supported = { atomic: { status: "supported" } };
          return {
            "0x38": supported,
            ...(window.metaStatus && {
              "0x61": { atomic: { status: window.metaStatus } },
            }),
          };
        },
      };
      window.addEventListener("eip6963:requestProvider", () =>
        window.dispatchEvent(
          new CustomEvent("eip6963:announceProvider", {
            detail: {
              provider: meta,
              info: { name: "MetaMask fixture", rdns: "io.metamask" },
            },
          }),
        ),
      );
      const control = {
        ...provider,
        request: async (req) => {
          if (req.method !== "wallet_getCapabilities")
            return provider.request(req);
          return req.params[1].includes("0xaa36a7")
            ? { "0xaa36a7": { atomic: { status: "supported" } } }
            : {};
        },
      };
      window.addEventListener("eip6963:requestProvider", () =>
        window.dispatchEvent(
          new CustomEvent("eip6963:announceProvider", {
            detail: {
              provider: control,
              info: { name: "Control fixture", rdns: "com.okex.wallet" },
            },
          }),
        ),
      );
      window.addEventListener("eip6963:requestProvider", () =>
        window.dispatchEvent(
          new CustomEvent("eip6963:announceProvider", {
            detail: {
              provider,
              info: { name: "Test extension", rdns: "test.ext" },
            },
          }),
        ),
      );
    });
    await p.goto(process.env.TEAM_ORIGIN + "/app/settings");
    await p.getByText("Wallet diagnostics").click();
    await p.getByLabel("Wallet to check").selectOption("test.ext");
    await button("Check wallet").click();
    await p.getByText(/Atomic batching reported for BSC testnet/).waitFor();
    await p.getByLabel("Wallet to check").selectOption("com.okex.wallet");
    await button("Check wallet").click();
    await p
      .getByText(/Chain 97 omitted.*Sepolia control · supported/)
      .waitFor();
    await p.getByLabel("Wallet to check").selectOption("io.metamask");
    for (const [status, message] of [
      ["ready", /requires an account upgrade/],
      ["supported", /Atomic batching reported for BSC testnet/],
      ["unsupported", /reports atomic batching is unsupported/],
      [null, /Chain 97 omitted/],
    ]) {
      await p.evaluate((value) => {
        window.metaStatus = value;
        window.metaRequests = [];
      }, status);
      await button("Check wallet").click();
      await p.getByText(message).waitFor();
      const calls = await p.evaluate(() => window.metaRequests);
      assert.deepEqual(
        calls.map((req) => req.method),
        ["eth_accounts", "wallet_getCapabilities", "eth_chainId"],
      );
      assert.deepEqual(calls[1].params, ["0x" + "11".repeat(20), ["0x61"]]);
    }
    console.log(
      "PASS simulated MetaMask selection and read-only chain 97 checks",
    );
    await p.getByLabel("Wallet to check").selectOption("");
    await button("Check wallet").click();
    await p.getByText(/does not report atomic batching/).waitFor();
    assert.equal(writes, 0);
    console.log(
      "PASS EIP-6963 wallet selection, legacy parameter retry and provider isolation",
    );

    console.log(
      "PASS grants, recurring and batch previews, unsupported wallet guard",
    );
    await p.goto(process.env.TEAM_ORIGIN + "/app/team");
    await button("Sign out").click();
    await button("Sign in to Teams").waitFor();
    console.log(
      "PASS mobile wallet choice, sign-in, team creation, invite, session restore, logout",
    );
    await p.goto(process.env.TEAM_ORIGIN + "/app/milestones");
    await p.getByText("Fund a milestone", { exact: true }).click();
    await p.getByLabel(/Agreed terms/).fill("Local acceptance test");
    await p.getByText(/^0x[0-9a-f]{64}$/).waitFor();
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.equal(writes, 0);
    console.log("PASS milestone terms and mobile layout");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
