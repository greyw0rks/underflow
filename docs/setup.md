# Run and verify Underflow

## Wallet-free development

Use Git, Node.js 22.23.4 and npm 10.9.9. The tests use Node’s TypeScript stripping and module hooks. Run the commands from the repository root. Work outside a synced or publicly served directory.

```sh
git clone https://github.com/greyw0rks/underflow.git
cd underflow
npm ci
npm run dev
```

Open [the guided demo](http://127.0.0.1:3030/app/demo). The first development request compiles the page. The local sample dataset is independent of the BSC index. The live dashboard can report missing configuration until you opt into the next section.

## Read the existing testnet

Start with a fresh checkout. If you already have an environment file, merge settings manually. Keep local overrides outside version control.

```sh
cp -n .env.example .env.local
```

Set the following entries in `.env.local` and restart Next.js. Rebuild after changing any public build variable.

| Setting | Purpose |
| --- | --- |
| `BSC_TESTNET_RPC_URL` | Server RPC for chain 97. The example provides a public endpoint. A provider may impose quotas |
| `NEXT_PUBLIC_ERC7984_ADDRESS` | Keep the cUSDCMock token address from the example |
| `NEXT_PUBLIC_UNDERFLOW_ADDRESS` | Set to `0xd04101d084eFE669b44b213C76e15D11A0D08b57`. This is the legacy anchor checked by the live route. The router also reads V2 and Next |
| `DATABASE_URL` | Optional restricted PostgreSQL reader for the indexed receipts. Use your own index for reconciliation. See [schema](../contracts/index.sql) and [pipeline](../contracts/goldsky-bsc.yaml) |
| `NEXT_PUBLIC_GOLDSKY_DELEGATE` | Public delegate address for the configured indexer. Only use an address you configured |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | Optional public Reown project ID for an allowed origin. Leave unset during isolated tests |

Every `NEXT_PUBLIC_` value can reach visitors. Keep database credentials, signing material and service keys out of these variables. Reading existing deployments requires no deployer key. Deployment and wallet validation scripts can spend test funds. Do not run them for a read-only review.

With the server running, try a metadata request from another terminal.

```sh
curl -fsS 'http://127.0.0.1:3030/api/v1/streams?id=3'
```

An RPC error or unavailable index is distinct from a successful zero balance. Check the selected chain and endpoint, then compare with the [recorded receipts](evidence.md). The hosted demo is the simplest way to review the indexed data.

## Team service

Team features use a separate PostgreSQL role. Provision a new database as an owner and follow the SQL order in [the isolated test harness](../contracts/p2/check.sh). The schema sequence is `contracts/teams.sql`, then `contacts.sql`, `mail.sql`, `governance.sql`, `automation.sql`, `execution.sql` and `access.sql` under `contracts/p2`. Use a transaction per migration and stop on any error. Review role creation before applying to an existing database.

- Set `TEAM_DATABASE_URL` to the restricted team application login. Keep it separate from the index reader and database owner.
- Set `TEAM_ORIGIN` to the exact site origin, including scheme and port. Review [origin tests](../contracts/p2/origins.mjs) before changing host or proxy behavior. Sign in separately on each hosted origin.
- Leave email and webhook delivery disabled unless configured for your own recipients. Use test allocations only. The scheduler creates approval requests and does not hold a wallet key.
- Review [team permissions and service configuration](../P2.md) and the [SDK examples](../sdk/README.md) before issuing scoped API keys. Revoke unused keys.

## Reproduce the checks

Run these in a fresh checkout without private environment files. Stop the development server first.

```sh
npm test
npm run typecheck
npm run build
npm --prefix sdk run build
```

The unit suite runs locally. A passing build does not attest to live payment settlement.

The optional Linux integration suite uses a disposable, socket-only PostgreSQL 17 cluster, Chromium and Foundry Anvil. Install PostgreSQL 17 server tools and the psql client, Foundry and Chromium system dependencies first. Run as a regular user. Make ports 3089 and 3090 available and leave WalletConnect unset.

```sh
mkdir -p .local/p1-tools
npm install --prefix .local/p1-tools playwright@1.66.0 axe-core@4.14.1
.local/p1-tools/node_modules/.bin/playwright install chromium
export PGBIN=/usr/lib/postgresql/17/bin
export PATH="$HOME/.foundry/bin:$PATH"
UI=1 bash contracts/p2/check.sh
```

Adjust `PGBIN` for your installation. The harness builds the SDK, starts the production build locally and uses disposable identities. Browser and contract-wallet fixtures establish local behavior. They do not establish support for every commercial wallet.

## Operational checks

[Health checks](../contracts/p1/health.mjs) compare the hosted app and indexed records. [Payroll monitoring](../contracts/p2/payroll-monitor.mjs) tracks scheduling and execution. Scheduled workflows can create public issues. Keep operational messages free of allocations, private endpoints, wallet credentials and customer data. Inspect existing receipts before repeating any interrupted action.
