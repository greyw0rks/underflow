const { chromium } = require("../../.local/p1-tools/node_modules/playwright");
const { generatePrivateKey, privateKeyToAccount } = require("viem/accounts");
const assert = require("node:assert/strict");
(async () => {
  assert.equal(process.env.TEAM_ORIGIN, "http://127.0.0.1:3089");
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ viewport: { width: 360, height: 812 } });
    p.setDefaultTimeout(12000);
    const a = privateKeyToAccount(generatePrivateKey());
    let connected = false;
    await p.exposeFunction("testRpc", ({ method, params }) => {
      if (method === "eth_chainId") return "0x61";
      if (method === "eth_requestAccounts") connected = true;
      if (method === "eth_accounts" || method === "eth_requestAccounts")
        return connected ? [a.address] : [];
      if (method === "personal_sign")
        return a.signMessage({ message: { raw: params[0] } });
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
    assert(await button("WalletConnect").isDisabled());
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
    await button("Sign out").click();
    await button("Sign in to Teams").waitFor();
    console.log(
      "PASS mobile wallet choice, sign-in, team creation, invite, session restore, logout",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
