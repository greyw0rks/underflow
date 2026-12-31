# Underflow

Confidential payroll, vesting and milestone grants on BNB Smart Chain testnet. A team can approve a payroll run in public while keeping individual amounts encrypted onchain. Recipients use their wallets to check what they have earned. Finance can reconcile a payment against its public receipt.

**[Try the wallet-free demo](https://underflow.questn.uno/app/demo) · [Open the live dashboard](https://underflow.questn.uno/app) · [Verify the recorded payments](docs/evidence.md) · [Run locally](docs/setup.md)**

Built for the BNB Privacy Hackathon, Zama confidential onchain finance track. Experimental software on chain **97** using **cUSDCMock** with six decimals. Use a disposable test wallet and test funds only. The contracts have not had an independent professional audit.

## A three-minute review

1. **Try payroll without signing.** Open the guided demo and follow a stream from the sender to the recipient. Demo balances, names and payments are illustrative.
2. **Compare with a public record.** Switch to BSC testnet and open [stream 3](https://underflow.questn.uno/app/streams/3). The sender, recipient, timing and transaction history are public. A ciphertext handle identifies an encrypted value. It does not show the salary.
3. **Check the receipts.** Use the [evidence guide](docs/evidence.md) to match both withdrawals and the revoked audit grant to the video. You can inspect the transactions without a wallet. A new wallet cannot decrypt the historical participants’ payouts.
4. **Inspect team controls.** Follow the [two-recipient run](contracts/p2/treasury-payroll.json) from funding through two votes to both claims. An app approval alone cannot move treasury funds.

If the site takes time to wake up, retry or open the [Render origin](https://underflow-g9jg.onrender.com/app/demo). Each origin requires a separate team sign-in.

## What stays private?

| Information | Who can see it |
| --- | --- |
| Addresses, transaction hashes, timestamps, schedules, votes and event handles | Anyone reading the testnet |
| Encrypted stream values | The contract and wallets granted access to each value, including the relevant sender and recipient |
| Treasury funding per line | Sponsor, that recipient and the designated reviewers can inspect the actual deposit |
| A payment shared for review | The selected auditor through a scoped grant. Expiry or revocation cannot erase a copy already obtained |
| Team requests before signing | The application server and authorized team roles process plaintext test allocations. The team database stores them. Database operators are inside this trust boundary |
| Demo data | Public examples with no link to a live payroll run |

FHE protects amounts during computation. It does not hide the transaction graph, prevent inference from timing, or protect a compromised browser. The historical examples disclose selected **test** amounts deliberately.

## How a payment works

1. The Next.js client prepares a schedule. The wallet and Zama SDK produce encrypted inputs and a proof for the target contract and sender.
2. The escrow requests a confidential transfer. It accounts for the actual encrypted amount received. A successful transaction alone does not guarantee a nonzero deposit.
3. The stream contract computes earned value from the funded ciphertext and public elapsed time. It widens the encrypted value before multiplication and uses integer division. Withdrawals account for prior payments. Read the [current escrow](contracts/UnderflowNext.sol) for pause, cancellation and refund behavior.
4. Goldsky indexes transfer activity. The server compares indexed records with chain receipts. The [settlement endpoint](src/app/api/settlements/route.ts) returns match information without exposing a plaintext payout.
5. Teams can schedule recurring requests, apply spending limits and collect reviews. The scheduled GitHub worker prepares requests. Wallets still sign funding, voting and claims.

## Code map

| Component | Start here |
| --- | --- |
| Dashboard, sample data, team screens | [App routes](src/app/app) and [components](src/components/app) |
| Encryption and wallet interaction | [Wallet](src/lib/wallet.ts), [payment preparation](src/lib/program.ts) |
| Historical and current stream contracts | [V1](contracts/Underflow.sol), [V2](contracts/UnderflowV2.sol), [Next](contracts/UnderflowNext.sol), [ID routing](src/lib/deployments.ts) |
| Grants and treasury | [Milestone vault](contracts/MilestoneVault.sol), [team treasury](contracts/TeamTreasury.sol) |
| Authentication, requests and developer API | [Server routes](src/app/api), [team schema](contracts/teams.sql), [migrations and tests](contracts/p2) |
| Client integrations | [TypeScript SDK](sdk/README.md) and [versioned routes](src/app/api/v1) |
| Operations | [Scheduled jobs](.github/workflows), [deployment notes](BSC-SETUP.md), [team operations](P2.md) |

## Quick start

Use Node.js 22.23.4 and npm 10. From a fresh checkout run

```sh
npm ci
npm run dev
```

Open [the local demo](http://127.0.0.1:3030/app/demo). No wallet key or production database is needed for the sample screens. See [setup and testing](docs/setup.md) for live configuration and isolated integration checks. The package’s private flag prevents accidental npm publication.

## Before any mainnet use

Commission an independent contract and privacy audit. Review ciphertext permissions, partial transfers, token compatibility, refund liveness and metadata leakage. Validate deployment configuration, monitoring, recovery and key custody with the intended operator. Exercise wallet compatibility and failure handling on the target network. The testnet contracts, sample token and hosted demo are unsuitable for real payroll.

The [contract review](contracts/P1-CONTRACT-REVIEW.md) and [privacy review](P1-PRIVACY-REVIEW.md) are development records with limited scope. They do not certify later changes. Please report suspected exposures privately to the maintainer. Never paste a key, signed payload, salary or database URL in a public issue.
