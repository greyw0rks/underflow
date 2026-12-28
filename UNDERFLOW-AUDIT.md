# UNDERFLOW implementation audit

Engineering review · Experimental BSC testnet release

**28 December 2026 update.** See [P1 test evidence and recovery guide](P1.md) for the isolated escrow deployment, AI reviews, replay and mobile results. The original findings below describe the earlier release.

**Testnet only.** The [live dashboard](https://underflow-g9jg.onrender.com/app) reads both escrow versions and reconciles BSC withdrawals with Goldsky records in Neon. The earlier [deployment record](BSC-SETUP.md) covers real testnet transactions. This review repeated read-only checks. No escrow migration or new onchain transaction was performed. Full hackathon acceptance and independent security review remain open.

## Findings and changes

| Specification area | Implemented in this pass | Residual risk or missing acceptance evidence |
| --- | --- | --- |
| Stream creation and funding | Validate the intended recipient, warn for contract recipients and check the encrypted wallet balance by permit before submitting. Review schedule and rights. | The check precedes inclusion. Verify actual funded units after mining. The updated creation path still needs a new end-to-end signing test. No live fee preview. |
| Claims and ownership | Recheck ownership on reveal and compare the paid handle before claiming. The dashboard checks the current block for positive entitlement. Clear displayed values on failed refresh. | Signing can race later state changes. Previous readers may retain historical information. V1 only supports full withdrawals. |
| Settlement and Goldsky | Match complete receipt order before pagination. Check block hash, height and transaction identity. Skip failed receipts individually. Show omitted counts and paginate by raw rows. Require two confirmations. | A matched event does not verify a positive or complete payment. Two confirmations do not guarantee finality. No continuous reorg replay, lifecycle index, retention monitor or full backfill test. |
| Insights and privacy | Reset selections when filters change, include the last minute, recheck grant and wallet after decryption, mask on tab hide and log actions in the current panel. Sanitize wallet errors. | Access history is transient, limited to the most recent 50 panel actions. Missing durable authenticated read history, organization isolation, server-authorized financial exports and recovery controls. The public API exposes metadata only. |
| Assets and sessions | Preserve saved unwrap references when checking other transactions. Respect explicit disconnect on navigation. Restrict framing, referrers and unnecessary browser features. | Recovery after browser storage loss needs the original hash. No WalletConnect or server login. Public wrapping and redemption can disclose amounts. |
| Navigation and design | Replaced sample addresses and placeholder links with actual BSC contracts. Checked 21 routes at 320, 390, 1024 and 1440 CSS pixels in reduced-motion Chromium. | Visual comparison against the four missing reference images, full screen reader and keyboard coverage, animation performance and low-end device testing remain open. |

## Contract boundaries

- Solidity 0.8.28 reproduced both saved escrow artifacts. The corresponding creation transactions were compared with the deployment inputs. Run `node contracts/verify-sources.mjs` for the local compilation checks. The compiler dependency override resolved the two advisories reported by npm at review time.
- The URL scheme reserves public IDs 1 and 2 for the legacy escrow. Later IDs map to V2 starting at NFT 1. Direct legacy creations beyond NFT 2 are outside this directory.
- Deployed escrow versions use plain minting and have no sender retry for short refunds. Their metadata and input handling remain unchanged. Avoid unsupported contract recipients. A successful cancellation is insufficient evidence of the refund amount.
- [UnderflowNext](contracts/UnderflowNext.sol) is now deployed separately on chain 97. It uses safe minting, pins the BSC asset, rejects reused input handles, tracks actual refund units for retries and supplies public NFT metadata. Its provisional 36,500-day limits on start offset and duration are engineering assumptions. Review product limits before adoption.
- The candidate requires separate tests against the FHE runtime for zero movement, retries, repeated inputs, recipient callbacks, ACL history and payment reporting. Compilation and arithmetic model tests cannot establish those properties. No change to existing rights or balances has been made.

## Verification and scope

The public API check verified stream 1’s withdrawal, stream 2’s owner, frozen schedule, withdrawals and refund, plus stream 3’s partial and remaining withdrawals. A read-only browser provider exercised grant selection, revoked-auditor restrictions, V2 ownership display and an already settled unwrap. The local tests include a two-opening receipt split across pages and 400 base-unit accounting cases. No new private permit was signed in this review.

See the [live Launch and Goldsky verification record](LAUNCH-BSC.md) and the [local prototype](LAUNCH-PLAN.md). The original roadmap also includes team administration, payroll, vesting, grant distribution, notifications, contacts, verification, SDK and enterprise controls. These remain separate workstreams.

## Try the walkthrough

Run `npm ci` and `npm run dev` with Node 22.23 or a compatible newer version. Open http://127.0.0.1:3030/app/demo in a fresh browser profile. The existing landing page and guided presentation are at / and /demo. Addresses, transaction hashes, simulated confirmations and explorer links in the demo are illustrative. Use fictional data only. Local storage contains readable demo amounts.

1. In the wallet menu choose Acme Studio. Open Assets and wrap some of the provided USDC. Check the standard and confidential balances.
2. Create a stream, use Maya’s demo wallet, enter an allocation within the balance, and choose a schedule. Check the sender balance and stream ID.
3. Switch to Maya and open that stream. Reveal earnings and withdraw a positive amount up to the available amount. Give the local reconciliation timer three seconds. The receipt, activity and payment should have the same hash.
4. Switch back to Finance to pause, resume or cancel. Cancellation freezes earned entitlement and credits unearned funds to the sender. Use another transferable stream to exercise NFT ownership changes before cancellation. Only the three sample identities can be selected in this demo.
5. In Insights, try Northline Audit before granting access. As Finance, grant one reconciled payment to the demo auditor with matching dates. Return to Northline, check the row and subtotal, then simulate revocation. The sample grant for a different auditor does not unlock Northline.
6. Use /testnet for the separate injected-wallet path. It requires BSC testnet. The demo wallets cannot sign on this page.

## Coverage against the two specifications

| Area | Implemented | Remaining release work |
| --- | --- | --- |
| Identity and onboarding | Demo account switching and separate injected-wallet connection with chain check | Signed backend sessions, nonce replay tests, WalletConnect, recovery and network onboarding |
| Assets | Per-wallet demo balances, six-decimal conversion checks, funding debits and settlement credits | Live mint and wrap passed. V2 wrapper redemption verified |
| Streaming | Wizard, scheduled accrual, pause, resume, cancel, transfers, simulated partial withdrawals | Stream 2 passed pause, resume, NFT transfer, cancellation, refund and final withdrawal. V2 adds encrypted partial limits. Further failed-transfer recovery tests remain |
| Contract and NFT | Compiled escrow using Zama encrypted arithmetic, ERC-7984 transfers and ERC-721 ownership checks | Audit, NFT metadata server and complete FHE settlement tests remain open |
| Privacy | Demo masking, reduced motion, inactivity concealment, temporary live decryption permits | Demo roles are presentation controls. They do not protect browser storage. Review historical ciphertext rights after transfer and disclosure through metadata |
| Insights | Simulated rows, date and stream scope, expiry, grant union, revocation and payment totals | V2 uses onchain grants and wallet permits. Tenant isolation, protected exports and durable read logs remain open |
| Indexing | Goldsky templates, restricted PostgreSQL schema, receipt matching with token address, parties, handle and log index | Test historical reprocessing, enforce retention and monitor lag and reorgs. A matched transfer can have zero value |
| Visual design | Existing lime, midnight, capsule navigation, sculpted panels, procedural Three.js art and mobile layouts retained. Separate testnet view uses the same palette | Four reference mockups were unavailable. Pixel parity, frame budgets, low-end devices, full keyboard and screen reader testing remain open |
| Documentation | /docs, /privacy and /security plus this audit | Distinguish design goals from deployed behavior in every remaining demo screen. No security certification |
| Later releases | P1 and P2 recorded in the supplied product specification | Teams, enterprise controls, SDK, vesting, grants products and additional payment models are outside this P0 pass |

## Live setup and verification

See [BSC setup](BSC-SETUP.md) for the current chain 97 configuration, funding, deployment and Goldsky steps.

## Verification record

- Solidity compiled with solc 0.8.28 for Cancun. Compilation does not validate FHE execution or token compatibility.
- Next.js production build generated all routes. TypeScript and the Node test suite cover build consistency, schedules, accounting and receipt classification.
- Chromium at 390px exercised conversion and creation, checked key routes for horizontal overflow and reached the missing-wallet state. Desktop checks covered withdrawal, receipt identity, reconciliation, pause, resume, preferences and a one-row auditor grant followed by revocation.
- Invalid receipt hashes returned HTTP 400. With missing service configuration a valid hash returned HTTP 503.
- Contract creation, deployed asset, input proof generation and a three-block Goldsky job were verified. The recipient and Goldsky independently decrypted the same withdrawal. See the stream 1 record for the scope of the grant and funding visibility.
