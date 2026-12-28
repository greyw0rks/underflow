# Underflow on BSC testnet

**Current dashboard.** New streams use Next. See [P1](P1.md) for version routing, hourly monitoring and the recovery drill. The Goldsky filter includes the Next escrow and was replayed from block 151119398 with the prior rows retained. The sections below record earlier deployment stages.


The local dashboard is at http://localhost:3030/app. Wallet actions are at /testnet and the local simulation is at /app/demo. Do not send mainnet funds to either wallet. This experimental escrow is unaudited.

## Prepared on this machine

- BSC testnet chain 97, [Zama’s hackathon resources](https://www.zama.org/post/zama-developer-program-mainnet-season-6-build-confidential-finance-on-bnb-chain), Solidity 0.14.9 and SDK 0.14.10 pinned from the next release channel. The SDK uses a Sepolia read client for public encryption key verification. Wallet transactions stay on BSC testnet.
- [cUSDCMock](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) wraps [USDCMock](https://testnet.bscscan.com/token/0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC). Both report six decimals and the wrapper reports rate 1.
- Dedicated deployer `0x67190F7005cAc5E435725cdCc56e0E318590c167`. Dedicated unfunded Goldsky delegate `0x52Bf200cb08278139F3aa9aee0eef918b0981600`.
- Private keys are local plaintext test keys under .local with file permissions 0600 and directory permissions 0700. Anyone with access as this OS user can read them. Do not share, upload, reuse for real funds, or copy the whole working directory to hosting. The project ignores .local and .env.local in Git and Vercel. Keep a secure backup if needed. Never fund the delegate.
- PostgreSQL 17 listens on loopback port 55497. The local web role can read the BSC receipt view only. The private Unix socket under .local trusts the local OS user. Run `npm run db:start` after a WSL restart. This local database cannot receive a hosted pipeline directly.
- Goldsky CLI and Turbo are installed inside .local. Run all commands from /home/greyw0rks/underflow in Debian with Node 22.23 or compatible.

## Deployment record

The [Underflow escrow](https://testnet.bscscan.com/address/0xd04101d084eFE669b44b213C76e15D11A0D08b57) was created in [transaction 0x1170…f31f](https://testnet.bscscan.com/tx/0x1170b6844ef24f160d27821a09b899b7f184b50ea61fd3249991498e9a50f31f), block 149481181. The fee was 0.0002068694 tBNB. The asset is the official cUSDCMock wrapper.

Run `npm run bsc:verify` to compare the creation input with contracts/Underflow.json through another BNB Chain RPC, verify the signer and token, and check deployed code. This check is independent of explorer source publication. The deployment hash is saved in .local/deployment.hash. Keep this marker. Do not redeploy to restart the interface.

Run `npm run bsc:encrypt` to generate a synthetic input proof bound to the deployed escrow. The test makes no onchain transaction. To run the workspace after a restart, use `npm run db:start` for the local database and `npm run dev` for Next. To transact, use a separate browser wallet with tBNB. Mint, approve, and wrap test tokens in order. Operator authorization lasts ten minutes and is unlimited in amount. Check the actual funded amount before treating a stream as funded.

## Indexing status

The delegate secret UNDERFLOW_DELEGATE was stored in the authenticated Goldsky project. The deployer key remains local. The rendered definition in .local/goldsky-bsc.yaml passed Turbo validation. The bounded underflow-bsc-probe job succeeded over blocks 149481181–149481183 with a discard sink. It did not persist payments. Goldsky hosted PostgreSQL requires a Scale subscription. No paid upgrade was made.

## Goldsky and PostgreSQL

- The [Neon project](https://console.neon.tech/app/projects/gentle-art-05506165) is under Grey on the free plan in AWS Frankfurt. The app reads Neon through DATABASE_URL. Local PostgreSQL remains separate.
- The [Goldsky dashboard](https://app.goldsky.com) uses Default Project. The underflow-bsc-testnet pipeline starts at block 149619150. A chain read at block height 149619176 found no streams. The original configuration for historical reprocessing is saved as .local/from-deployment.yaml. Its sink writes only cUSDCMock records involving the escrow into underflow_private.bsc_testnet_transfers. UNDERFLOW_POSTGRES stores the writer credential.
- The writer has CREATE on this project database and USAGE and CREATE on the private schema. These are required for Goldsky startup even with pre-existing tables. The web role has USAGE on the schema and SELECT on the metadata view only.
- The continuous pipeline consumes Goldsky trial credits. A connected database can consume Neon compute allowance even when the table has no new transfers. Check usage in both dashboards. To stop consumption from the pipeline run `npm run goldsky -- turbo pause underflow-bsc-testnet`. Use `npm run goldsky -- turbo resume underflow-bsc-testnet` to resume. Use `npm run goldsky -- turbo list` to check state.
- The test wallet can grant the delegate access to eligible records for cUSDCMock for one hour. This access is broader than an individual stream grant. Revocation cannot erase previously retrieved records. A missing delegation can produce null amounts which require historical reprocessing. Check a withdrawal or refund receipt with Check index. Do not share the database URL or key files.

## Stream 1 verification

The [live dashboard](http://localhost:3030/app) reads BSC testnet without a wallet. Select a stream and connect an authorized account to reveal amounts. A one-day signed decryption permit and the optional one-hour Goldsky delegation are independent. Hiding values clears the display. It does not revoke a permit. Use [testnet actions](http://localhost:3030/testnet) to create another stream with your own test wallet. The [simulated workspace](http://localhost:3030/app/demo) uses separate data.

1. The sender minted and wrapped test tokens and [funded stream 1](https://testnet.bscscan.com/tx/0xed9ea6a795fa9b2e2418d893910eaf1f791857945735788f0b6d22daba6da640) at block 149621444 for 90 seconds. Recipient decryption confirmed positive funding and zero paid. A simulated sender withdrawal reverted.
2. The recipient [withdrew at maturity](https://testnet.bscscan.com/tx/0x836a0df2c2b1b782728a00dbeb4113f75ff6e2fe4af64dd4e1999fd108c9047c) at block 149622234. Recipient decryption confirmed that funding, payout and the fresh wallet's balance matched.
3. Goldsky indexed both transfers. Only the recipient delegated cUSDCMock access. The inbound funding record had a decryption error and no amount. The outgoing payment at log 15 decoded successfully and matched the recipient result in Neon. The recipient [revoked the delegation](https://testnet.bscscan.com/tx/0x8369a58cd0ed6f4f736b131f893f005a39999746ca76b5d8b21fb266f4faeec2).
4. Chromium used an injected test provider with the recipient signer to verify reveal and concealment. The public /api/live response matches outgoing receipts against onchain logs and omits decrypted values. A match alone cannot certify a nonzero payment. A retail wallet extension and additional settlement paths still need testing.

With Next running on port 3030, run `node contracts/check-dashboard.mjs` to verify the live escrow, public response fields and stream 1 withdrawal receipt. It requires no wallet signature and sends no transactions.

## Render production

The [dashboard](https://underflow-g9jg.onrender.com/app) and [wallet actions](https://underflow-g9jg.onrender.com/testnet) run on the free Render service linked to the main branch. Production uses BSC testnet chain 97. Changes require a fresh deployment.

Run `UNDERFLOW_ORIGIN=https://underflow-g9jg.onrender.com node contracts/check-dashboard.mjs` for a read-only production check. The production secrets are DATABASE_URL for the receipt view and BSC_TESTNET_RPC_URL. Only the escrow, token and delegate addresses are public configuration. Keep wallet keys and database writer credentials off Vercel.

## Live workspace

- [Assets](https://underflow-g9jg.onrender.com/app/assets) reads tBNB, public mock tokens, allowance and escrow operator status from the connected wallet. Sign to reveal cUSDCMock. Mint, approve and wrap are separate transactions with public amounts.
- [Streams](https://underflow-g9jg.onrender.com/app/streams) lists twelve agreements per page. Filters and CSV downloads apply to the current page. [Create](https://underflow-g9jg.onrender.com/app/streams/new) requires a funded test wallet and time-limited operator authorization. Verify funding after creation. [Stream details](https://underflow-g9jg.onrender.com/app/streams/1) uses the stream's flags, schedule and current wallet for controls.
- [Activity](https://underflow-g9jg.onrender.com/app/activity) matches openings, withdrawals and refunds to indexed token logs. It excludes actions without a corresponding token transfer, including pauses and ownership changes.
- [Insights](https://underflow-g9jg.onrender.com/app/insights) sums the connected participant's funded, paid and accrued unpaid amounts on the filtered page. The figures are current stream totals, not a historical breakdown by beneficiary. Exports exclude decrypted values.
- [Settings](https://underflow-g9jg.onrender.com/app/settings) manages masking, operator revocation and token-wide Goldsky delegation. Delegation is independent of scoped demo auditor grants. The original escrow supports only full withdrawals. V2 adds partial amounts and independent reporting permissions.
- [Demo](https://underflow-g9jg.onrender.com/app/demo) and its subpages use local sample data and simulated roles. The live workspace never imports their balances or permissions.

## Stream 2 lifecycle verification

The [second stream](https://underflow-g9jg.onrender.com/app/streams/2) exercised the deployed escrow on chain 97 with local test signers. The original owner claimed all earnings available before transfer. The sender later cancelled while paused. The contract preserved 37 seconds of accrual and transferred the unearned portion back to the sender. The new owner claimed the remaining entitlement.

| Action | BSC testnet receipt |
| --- | --- |
| Open | [0xaaac9925…00a856](https://testnet.bscscan.com/tx/0xaaac9925483d7894082120fb39c259474cb1a757d786210e9765baacd100a856) |
| Pause | [0x0746c7d8…fa5d03](https://testnet.bscscan.com/tx/0x0746c7d8b0d4de646ad59b18659dbcb1b6ff95f64c78668bdd04f1bfa0fa5d03) |
| Revoke operator | [0x37052177…4e9491](https://testnet.bscscan.com/tx/0x370521779b19ccb6f5d6a393874945f00525d4b177fcde611d43ee9f0e4e9491) |
| Resume | [0x6af56e1f…abe23e](https://testnet.bscscan.com/tx/0x6af56e1f8565d8e9c24017ab635e536d795d5feae9ae59ee46b05c8ec1abe23e) |
| Withdraw while active | [0x2a476afa…e1a46c](https://testnet.bscscan.com/tx/0x2a476afa1144b29f797992cab133fa7769c21329bb9c6c485dcb144daae1a46c) |
| Transfer NFT | [0xa83695b7…2136c1](https://testnet.bscscan.com/tx/0xa83695b7073a1a4ea90f1da0763f8a4874fadd6462b8504af9cdde05d52136c1) |
| Pause again | [0xcb930901…732761](https://testnet.bscscan.com/tx/0xcb930901446a2cbedad2990b71b2aec79d1540e5583d2beef73bee7e1e732761) |
| Cancel and refund | [0x3e86af8f…4aef52](https://testnet.bscscan.com/tx/0x3e86af8f3667f302207435806d793b387d10507cced5ea5f3f580fa50e4aef52) |
| Withdraw after cancellation | [0xb18b5f77…7e5aac](https://testnet.bscscan.com/tx/0xb18b5f773c05bf4af1ec87a5d883844d4702c7be91266b843a174b033e7e5aac) |

The current owner and sender independently decrypted the funded and paid totals. All three wallet balances matched the payout split and refund calculated from the confirmed timestamps. Goldsky matched both payouts, funding and refund to BSC logs. No new decryption delegation was granted. Unauthorized actions were simulated without paying gas. The former owner could no longer withdraw. The sender could neither resume nor cancel again after cancellation, and the current owner could no longer transfer.

The test owner's local key is in .local/flow-owner.key. Keep it private and limited to this testnet. Run the production check above to recheck the final schedule, owner and indexed receipts without signing.

## V2 deployment and test record

[Underflow V2](https://testnet.bscscan.com/address/0xe2ba6f6dc8b92ee20467455e0753678acb4d05b2) was [deployed](https://testnet.bscscan.com/tx/0xcb664544d963c1231a990510ef00c66c74871cee8098dbde810fc99e15c5cad8) at block 149951882. V1 remains unchanged. Public stream numbers 1 and 2 point to the two original V1 NFTs. New links use the V2 NFT ID plus two. Future direct V1 creations are outside this directory. The public environment variable for the original escrow stays unchanged. Contract selection lives in src/lib/deployments.ts.

- [Stream 3](https://underflow-g9jg.onrender.com/app/streams/3) is V2 NFT 1. Its recipient withdrew an encrypted [partial amount](https://testnet.bscscan.com/tx/0xa7062ebce895f97a2a126c841bb8e25a7b36cb1f8291a5d83f8a5299d6a98d34) and then [the remainder](https://testnet.bscscan.com/tx/0xae204243a18fe7a77caada728ce91f2da42b9dc1f747f1920da153febfaff3e8). The sender decrypted both receipts and verified their sum against the stream. Use Reveal totals on the stream details page to enter a limit. Blank requests all currently available earnings.
- [Assets](https://underflow-g9jg.onrender.com/app/assets) creates a public unwrap request for the connected wallet. Retain its hash for recovery. The wrapper can settle automatically. Check & finalize verifies the signed public result and only submits a finalization if the request remains pending. The [test request](https://testnet.bscscan.com/tx/0x5d2f7296f590aa6d6c1c90d431311cf5473ab448df6e6edd55c8df950fac4a04) produced a [public payout](https://testnet.bscscan.com/tx/0xf08cb112cd561c61da0d204b32583e1169b7c2a2f95485669f090ae95f6e6915) of 0.1 USDCMock. The fallback submission was unnecessary.
- [Insights](https://underflow-g9jg.onrender.com/app/insights) supports selection of V2 cUSDCMock settlement IDs within a reporting period. Each grant creates a dedicated ReportScope principal with access only to selected payment ciphertexts. The issuer must be the sender of every selected stream. The [test grant](https://testnet.bscscan.com/tx/0x153aa12f61c7afa9efee0bf81b12f850ff658df9bac1df19a0443fcf99ba670e) authorized payment 1. Payment 2 failed delegated decryption. After [revocation](https://testnet.bscscan.com/tx/0x40b89637910844221c2cbe31d3e887ef1232494eb8f77398f7a88d40757a8ae7) payment 1 also failed. Revocation cannot erase copied data or independent participant rights. Grant metadata is public. Display labels stay on the issuer's device. An open report checks revocation every five seconds and hides on tab changes or expiry.

Use node contracts/compile-v2.mjs to compile and node --env-file=.env.local contracts/deploy-v2.mjs to check the stored deployment. Keep .local/v2.hash intact. Testnet only. No audit has been conducted.

A [second short grant](https://testnet.bscscan.com/tx/0x25800fa40654ece98d1e711c3a9dc7cdaf24d14701f083f76040d02138b81f3d) exercised automatic expiry separately. The ACL expiration matched the onchain grant. An attempted delegated payment read after expiration failed.

The existing Goldsky pipeline was resynced from V2 deployment block 149951882. The original six V1 transfer records remain in Neon. For a new empty database, replay from the V1 deployment block to include those records. The production smoke check now covers all three test streams.

## Launch indexing

The existing underflow-bsc-testnet Turbo pipeline indexes cUSDCMock and NOVA. The [template](contracts/goldsky-bsc.yaml) filters both stream escrows and the Launch contract. The current deployment replayed from 150015459 after resetting its indexing checkpoint. Earlier V1 and V2 transfers remain in Neon. For a fresh database use start_at "149619150" to include all releases. Keep the same transfer ID primary key and restricted bsc_receipts view. Check the trial credit balance before further replays.

The Launch API matches chain 97 transaction and block identity, token, event order, parties, handle and log index. Public output contains receipt metadata only. The wallet can decrypt its individual transfers through Zama. No additional token decryption authority was granted to the indexer. Missing Goldsky decryption permission does not imply a zero payment. See [Launch tests](LAUNCH-BSC.md).
