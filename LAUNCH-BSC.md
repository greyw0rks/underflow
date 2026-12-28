# UNDERFLOW Launch on chain 97

[Launch](https://underflow-g9jg.onrender.com/app/launch) uses the [Launch and NOVA contract](https://testnet.bscscan.com/address/0xb191e604198Ce3B69cdaf876E920FB741Bc72d6F) created in [block 150015459](https://testnet.bscscan.com/tx/0xdbf045852b9afca1c61876fc8a0e78ed69d577991bce055896c586ee4c38bf32). Existing V1 and V2 stream escrows are unchanged. This is experimental testnet software. All assets are valueless.

## Try it

1. Connect an injected wallet with test gas on BSC testnet. Use Assets to mint, approve and wrap USDCMock. Wrapping is public.
2. Select a round by ID. Anyone can create a fixed-price round. The contract issues the round’s NOVA inventory directly into custody. Test supply grows with each round. There is no real project token or external liquidity.
3. Authorize Launch for ten minutes, submit a request of 50 to 5,000 cUSDCMock and verify the actual result using Reveal position. Revoke the operator when finished. One entry per wallet per round includes zero-value entries. Excess requests are clipped to remaining capacity. No further debit occurs after the round closes.
4. At the deadline anyone may seal and then finalize. The contract verifies a Zama proof over the public threshold result. The two actions are separate and require gas. Retry if the proof service is delayed. No background keeper runs.
5. On success claim the nontransferable vesting position. Reveal and withdraw available NOVA. At 20 NOVA per cUSDCMock, the initial unlock is twice the deposit in six-decimal units. The remaining 18 times the deposit accrues linearly from close. On failure reveal and refund the actual deposit. The project can independently collect proceeds or recover inventory. Payouts account for actual transfers.
6. [Goldsky Launch transfers](https://underflow-g9jg.onrender.com/app/launch#launch-activity) lists matched payments across rounds. Search by transaction hash, connect the participating wallet and choose Reveal transfer. The browser verifies the BSC receipt and requests an asset-specific Zama permit. Hide the amount before screen sharing. Wallet identities, timing, a fully subscribed target and token wrapping may allow inference. Stream auditor grants remain separate.

## Reproduce checks

The accelerated test used the same BSC contract with a 240-second duration. The active example uses 180 days. Each private amount below was verified with a wallet permit. Public receipts establish the transaction and event identity.

| Round | Verified actions |
| --- | --- |
| [1](https://underflow-g9jg.onrender.com/app/launch?id=1) | [500 cUSDCMock contribution](https://testnet.bscscan.com/tx/0x0f64a229e58ba0c42c45aa2d28efd684d75acf2206d4390cab48f2cb151f1eea), [stream claim](https://testnet.bscscan.com/tx/0x649c8b866d0fb7d78aed2e0fb02ca6d7e21f20c22eab4274add29f569784a045), [2,087.5 NOVA at second 29](https://testnet.bscscan.com/tx/0x072d47eec7dbaa8145cb8580d406ea4992ccfb5e167576099832980a329401e3), [7,912.5 NOVA at completion](https://testnet.bscscan.com/tx/0x6f8696e22daf1dc79bcbb489ef6433f96aab2462f7aef5384c7fbd8acce10425). The project collected 500 cUSDCMock. |
| [2](https://underflow-g9jg.onrender.com/app/launch?id=2) | [500 cUSDCMock contributed](https://testnet.bscscan.com/tx/0xb81be748952236691ce452796e9537f8da5252b88e33ecc086624a346a0f58e3) toward a 1,000 target. [Full refund](https://testnet.bscscan.com/tx/0xc67f6da1a79df0e975633f94692ec991d481255fe122cc2c51a66efb85764bc5) verified by balance delta. Project recovered 20,000 test NOVA. |
| [3](https://underflow-g9jg.onrender.com/app/launch?id=3) | [Test round created](https://testnet.bscscan.com/tx/0x752bed89509f4f749049a12569ada0d4af954803b54329ff8a45f67bb73490b3) for 10 million test NOVA. Closes 29 December 2026 at 19:32:10 UTC. Finalization and collection require manual transactions after closing. |

The test runner also confirmed rejection of a duplicate claim, a project withdrawal from an investor position, a refund on success, and a claim or withdrawal on failure. Recovery from a prolonged relayer outage remains untested.

## Two-investor tests

Round 4 used a 500 cUSDCMock target. The contract accepted contributions in transaction order. Round 5 had a 1,000 target and missed it. The same wallets contributed to both rounds. Checks compared decrypted entries, cumulative payouts and wallet balance changes.

| Investor | Requested in each round | [Round 4](https://underflow-g9jg.onrender.com/app/launch?id=4) accepted | Vested NOVA withdrawn | [Round 5](https://underflow-g9jg.onrender.com/app/launch?id=5) refunded |
| --- | ---: | ---: | ---: | ---: |
| First | 400 | [400](https://testnet.bscscan.com/tx/0xbce0149153186517b4856665d2b8258888ad2b4e63fcea31c5aa5330d5574609) | [8,000](https://testnet.bscscan.com/tx/0x4989fdaf76042c7f3f0ad977f31913a14b4cce39df55f599db0a72381677c3d1) | [400](https://testnet.bscscan.com/tx/0x85a5cbe344f4ccdea668942f908767bcc94e756091e702f031a72ebb40db7bad) |
| Second | 350 | [100](https://testnet.bscscan.com/tx/0x33d71059ad12558cb9c8749fa3d31cee463eefc7bfdc70d875c68ca04e2220b3) | [2,000](https://testnet.bscscan.com/tx/0x3c751a22994b55f9d7f7611197cb2d1d9065b712c28c13470dda19a1d9a2bf7a) | [350](https://testnet.bscscan.com/tx/0x7866cb2e3c984efb9f18f4b46be8b745793fd4a1784e2f28264a21cb58de9b65) |

The second wallet retained 250 cUSDCMock in round 4. Both operator grants were revoked. The project collected 500 cUSDCMock and recovered 20,000 NOVA for the failed round. A [repeat refund](https://testnet.bscscan.com/tx/0x13f709ff4c47f29b923a19b51724075b4984a56037c07410a27326b66693840f) succeeded with an encrypted zero transfer. The investor’s cash balance and refund total were unchanged. Each transfer event remains visible, including zero transfers. Never sum receipt counts as payments.

The existing Goldsky pipeline was extended and replayed from block 150015459. The production metadata endpoint matched 23 transfers across five rounds, including the zero transfer. Run `UNDERFLOW_ORIGIN=https://underflow-g9jg.onrender.com node contracts/check-launch-index.mjs` for the read-only regression test. The testnet runner uses the existing journal with `--multi` and optionally `--refund-retry`.

- Run `npm test` for the client ABI and accounting tests. Run `npm run typecheck` for the frontend.
- Run `node contracts/compile-launch.mjs` to reproduce the artifact with Solidity 0.8.28, Cancun and viaIR. Vendored ERC-7984 sources come from the npm archive for @openzeppelin/confidential-contracts 0.5.3. Its advertised FHE peer is 0.11.1. This build uses the project’s 0.14.9 compiler library. Compatibility was exercised for the sale paths only.
- Run `UNDERFLOW_ORIGIN=https://underflow-g9jg.onrender.com node --env-file=.env.local --experimental-strip-types contracts/check-launch.mjs` for read-only verification. Requires BSC_TESTNET_RPC_URL.
- The stateful testnet runner in contracts/launch-test.mjs requires the existing local test identities and an explicit broadcast flag for writes. Keep its transaction journal in .local. Never upload keys or reuse test credentials in production.

