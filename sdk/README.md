# Underflow testnet SDK

This ESM package targets BSC testnet (97) and requires viem 2. From the repo root run `npm ci`, then `npm pack ./sdk --pack-destination .local`. Install the resulting tarball and viem in a Node 22 application. No registry publication or wallet key is required.

```ts
import {client,parsePayroll,payroll,vesting,vested} from "@underflow/testnet-sdk";

const stream = await client().stream("5");
const csv = "recipient,amount\n0x1111111111111111111111111111111111111111,1.25";
const sender = "0x2222222222222222222222222222222222222222";
const run = payroll(parsePayroll(csv), sender);
const now = Math.floor(Date.now()/1000);
const terms = vesting(now + 3600, 30 * 1440, now);
console.log(stream.id, run.items.length, vested(run.total, terms, terms.end));
```

Use `client(origin, fetchImplementation)` to select a trusted Underflow deployment. The default client reads public metadata from Render without cookies. Use Node or a same-origin web app. Stream IDs are public dashboard IDs.

The CSV parser accepts two unquoted columns with an optional recipient,amount header. Validate with payroll before use. Supply a third argument containing any excluded contract addresses. Totals are bigint micro-units with six decimals. Do not log real allocations. Vesting uses Unix seconds for timestamps, whole minutes for duration and integer rounding. Quotes assume full funding. This package does not submit transactions, manage signing keys or decrypt balances.

## Scheduling in 0.2.0

```ts
import {schedule} from "@underflow/testnet-sdk/schedules";

const now = Math.floor(Date.now()/1000);
const rows = [{recipient:"0x1111111111111111111111111111111111111111", amount:"1.25"}];
const {openings,total} = schedule("recurring", rows, now + 86400, 14, 3, now);
```

The parameters are program, allocations, first start in Unix seconds, fixed days per period, period count and current Unix seconds. Use recurring for 2–12 periods of 7, 14 or 30 days. Use grants for one period of 1–3650 days or batch for one period with a fixed 60-second duration. Start zero means confirmation time for grants and batch. Amounts are per recipient per period. Total uses micro-units. Validate sender and excluded addresses using payroll before scheduling. The limit is 50 distinct recipients and 100 streams per plan. The SDK produces a preview only.

## Cliff vesting and milestone grants in 0.3.0

Import `cliffVesting` and `stagedGrant` from `@underflow/testnet-sdk/schedules`. Validate recipients with payroll first. Using rows and now from the scheduling example above:

```ts
const vest = cliffVesting(rows, now + 86400, 365, 25, now);
const grant = stagedGrant(rows, [
  {name:"Prototype", percent:40},
  {name:"Delivery", percent:60},
], 30, now);
```

Cliff arguments are lines, future cliff time in Unix seconds, whole days of subsequent accrual, whole percent and current Unix seconds. The first locked stream accrues over 60 seconds at the cliff. A second locked stream for any remainder begins immediately afterward. Each stream requires funding.

Grant arguments are lines, 2–12 uniquely named stages totaling 100 whole percentage points, duration in days per stream and current time. Stage order is outermost. Confirm delivery before funding each row. No funds are committed for future stages. Both helpers round down to six decimals and allocate remaining units to the last tranche. Zero-value tranches are rejected. The helpers produce plans only.

## Developer API and signed events in 0.4.0

Use Node 22 and viem 2. The default origin is the Render testnet deployment. Public reads omit cookies.

```ts
import {api} from "@underflow/testnet-sdk";
import {milestoneDigest, vaultAbi, vaultAddress} from "@underflow/testnet-sdk/vault";
const reader = api();
const page = await reader.streams(0, true);
// For an existing milestone use await reader.milestone("1").
const digest = milestoneDigest("Unique agreed reference and acceptance criteria");
```

GET /api/v1/streams accepts page 0–10000, activity 0 or 1 and an optional public stream id. The response includes chainId 97, version 1, snapshot block, timestamp, count, streams and matched public activity. A null settlements field means the index was unavailable. GET /api/v1/milestones?id=1 returns the public vault, sponsor, recipient, terms digest, approval count, threshold, deadline and pending, approved or expired state. A missing award returns 404. Approved and expired describe claim eligibility. Check the encrypted paid total separately. Public endpoints are read-only. The separate team endpoint accepts drafts for review.

For an opted-in server webhook, use the exact UTF-8 request body and server secret. Example for a Node receiver using the Fetch API:

```ts
import {verifyEvent} from "@underflow/testnet-sdk/events";
const event = verifyEvent(await request.text(),
  request.headers.get("x-underflow-timestamp") ?? "",
  request.headers.get("x-underflow-signature") ?? "",
  process.env.UNDERFLOW_WEBHOOK_SECRET!);
```

Reject verification exceptions. Persist event.id with a uniqueness constraint before processing. Acknowledge accepted and duplicate deliveries with a 2xx response. The HMAC-SHA256 signature covers the timestamp, a dot and the raw body. The verifier accepts five minutes of clock skew. Payloads contain only version, id, type and created. A release is an authorization, never settlement proof.

## Team API and encrypted audit files in 0.5.0

Install the supplied tarball with npm install ./underflow-testnet-sdk-0.5.0.tgz viem@2. Use a server secret from Team → Access. Never ship it in browser code. Both scopes support GET /api/v1/team using an Authorization header with a Bearer key. The snapshot contains team and verified domain information, recent request statuses and that key's draft statuses. It omits allocations. Only propose keys can POST application/json to the same endpoint.

```ts
import { teamClient } from "@underflow/testnet-sdk/team";
const client = teamClient(process.env.UNDERFLOW_TEAM_KEY!);
const snapshot = await client.snapshot();
// Requires the propose scope and an existing team policy.
const receipt = await client.propose({
  program: "batch", csv: "0x1111111111111111111111111111111111111111,0.01",
  days: 1, periods: 1, start: 0
}, "payroll-batch-001");
```

Use a unique Idempotency-Key per proposal (12–80 letters, digits, underscores or hyphens). Retry with identical JSON and the same key. A different payload returns 409. The service accepts up to 8 KiB per draft, 60 calls per minute per key and 30 pending drafts per team. Drafts expire after 24 hours. The owner must review and import a draft before normal approvals. Keys cannot approve, sign or release payments.

Read an export locally with a separately supplied passphrase of at least 12 characters. Keep the plaintext and passphrase out of logs. Check the team ID before processing rows. Anyone with the passphrase can create a file, so use the live journal to confirm provenance.

```ts
import { readFile } from "node:fs/promises";
import { decryptAudit } from "@underflow/testnet-sdk/audit";
const page = await decryptAudit(await readFile("journal.ufaudit", "utf8"), passphrase);
if (page.org !== expectedTeamId) throw Error("Different team");
```
