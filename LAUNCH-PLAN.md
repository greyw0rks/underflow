# UNDERFLOW Launch

See [the deployed BSC testnet version](LAUNCH-BSC.md) for current behavior. This page describes the earlier local simulation and design.
## Try the local prototype

Run `npm run dev` in underflow and open [Launch](http://127.0.0.1:3030/app/demo/launch). Use fictional amounts. The simulation uses component memory and clears on reload. It makes no wallet requests. Masking only changes the display. Neither Zama nor Goldsky processes these numbers.

1. Deposit the simulated 10 million NOVA allocation. The fictional supply is 100 million. One participant has 5,000 cUSDC available. The model accepts one contribution of 50 through 5,000 cUSDC with up to six decimal places.
2. Contribute 500. Simulate a full subscription, then claim the noncancelable stream. Expect 10,000 NOVA, including 1,000 immediately available. Withdraw it. At day 90 another 4,500 is available. At day 180 the last 4,500 is available. Check the settlement history and remaining entitlement.
3. Reset and simulate a missed target. Claim the full contribution once. There should be no vesting claim. Switch to public view to check masking.

The model treats the 500,000 cUSDC target as both minimum and hard cap. Other investors fill the remainder on success. Failure leaves a shortfall. This is an explicit scenario choice for testing. A deployed project must never be able to select its own outcome. All vesting starts at the same sale close, including for late claims.

## Testnet implementation sequence

| Phase | Work | Acceptance gate |
| --- | --- | --- |
| 1. Define the sale | Pin chain, test tokens, price, decimals, treasury, cap, close time and distribution rules. Deploy a dedicated mock confidential NOVA and a separate vesting escrow. Current UNDERFLOW deployments only support cUSDCMock. | Test token transfer, ACL, decryption and six-decimal round trips with isolated wallets. Verify actual escrow funding before opening. |
| 2. Contributions | Implement a single fixed-price sale. Bind encrypted requests to investor and contract. Apply per-wallet and remaining-cap limits to accepted funds. Account for actual transferred units and return excess. | Test minimum, maximum, duplicate requests, simultaneous last contributions, zero movement, insufficient balance, closure and retry. Reconcile every debit with accepted funds or refundable credit. |
| 3. Finalization | Freeze deposits at close. Establish a verifiable threshold outcome with minimal public disclosure. Finalize once. Keep funds in escrow until success. On failure return NOVA to the project and let investors reclaim actual deposits. | Prove the selected SDK and chain support the operations and proof verification within gas limits. Simulate delayed proof delivery, failed transfers and retries. A failed sale cannot pay treasury or issue allocations. |
| 4. Distribution | Use investor-initiated claims. Multiply accepted cUSDC base units by 20. Release one tenth at close and vest the remainder linearly over 15,552,000 seconds. Track actual paid units. Disable sender cancellation, pauses and transfers. | A repeated claim cannot mint a second entitlement. Check late claims, rounding, the last unit, zero payouts and conservation across treasury, escrow and investors. |
| 5. Insights | Record distinct contribution, refund, unlock and withdrawal events. Reconcile canonical receipts by chain, contract, hash, log index and encrypted handle. Extend Goldsky and Neon for both assets only after explicit delegation. | Reprocess historical blocks and simulate duplicate events and reorgs. Denied or missing reads stay unavailable. Never return plaintext via public APIs. Test scoped report expiry and revocation separately from token delegation. |
| 6. Release | Add a separate feature flag and addresses. Review disclosure through wallet links, timing, sale outcome, withdrawals and public wrapping. Require explicit approval before any deployment. | Independent review of contracts, privacy, operational recovery, jurisdiction and eligibility before any real fundraising. |

Defer auctions, proportional oversubscription, liquidity, two-way treasury streaming and secondary trading. The first test should use one fixed price, one round and valueless assets.
