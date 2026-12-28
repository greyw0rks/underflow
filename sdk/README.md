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
