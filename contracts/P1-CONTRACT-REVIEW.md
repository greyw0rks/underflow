# UnderflowNext contract review

28 December 2026 · Independent local AI review · BSC testnet only

**Decision.** Proceed with isolated tests on chain 97 using valueless mock assets. Keep the existing dashboard and settlement routes on their original contracts until version-aware routing and recovery controls are tested. This assessment covers source and ABI compatibility. It provides no third-party audit certification or approval for real assets.

## Evidence

The baseline was commit `21ed161`. I reviewed the revised working tree, including these SHA-256 digests.

| File | SHA-256 |
| --- | --- |
| UnderflowNext.sol | `e4bfda09abe30b2ad01ed34d6ff7cdacc331331f0252dcbbfe9f8a967a035d33` |
| Reporting.sol | `023ea3218446c7ea1cfffb19f9253b6547b13640da872eee560d401d96167ee8` |

I compiled the revised ABI with solc 0.8.28 and compared function selectors, mutability, return types, event signatures and indexed flags against the saved UnderflowV2 artifact using viem. All 38 prior functions and events matched. The only additions were `refunded(uint256) → bytes32` and `retryRefund(uint256)`. The comparison does not establish equivalent on-chain behavior. I sent no transactions.

## Two findings addressed during review

1. **Refund visibility.** The initial private mapping made the cumulative refund difficult for the sender to reconcile without enumerating payments. [UnderflowNext.sol, lines 35 and 133–141](UnderflowNext.sol#L133) now provides a ciphertext getter and authorizes the sender on the updated total. A wallet must still obtain a valid permit before showing the value.
2. **Funding receipt order.** [Opening a stream](UnderflowNext.sol#L65) now emits Opened immediately after accounting for funding, before the ERC-721 receiver callback. This keeps intervening receiver activity out of the [receipt matcher’s funding interval](../src/lib/settlement.ts#L26). A failed safe mint rolls back the transfer, event and consumed input together.

## Recovery expectations

| Observed outcome | Required action and acceptance check |
| --- | --- |
| Cancellation transaction reverted | Re-read the stream. A revert rolls back the freeze. Retry cancellation only if still eligible. Accrual may have continued. |
| Cancellation succeeded with zero or partial movement | The sender can call retryRefund after the freeze. Reconcile the sender’s decrypted cumulative refund against funding less earned units at the frozen time. |
| Transfer confirmed and actual movement unknown | Keep status unverified while the relayer is unavailable. Reconcile the receipt and permitted handles after recovery before considering another submission. |
| Recipient payment zero or short | The current owner can retry withdrawal. Paid increases by actual movement. Generate fresh encrypted input for another partial withdrawal if the prior call succeeded. |
| Fully refunded stream receives another retry | Expect zero additional units. A new payment record can still be created. Exclude event counts from paid totals. |

[Accrual](UnderflowNext.sol#L90) uses the stopped or paused timestamp, caps elapsed time and returns full funding at maturity. With a duration bounded to 36,500 days the product of uint64 funding and elapsed seconds fits uint128. [Withdrawals](UnderflowNext.sol#L154) and [refunds](UnderflowNext.sol#L133) use separate cumulative counters. This depends on the pinned asset returning a valid moved amount no larger than the requested amount. The plaintext local fixture can exercise accounting branches but cannot validate FHE operations or decryption permissions.

## Conditions before routing new users

- **Address identity.** [Deployment helpers](../src/lib/deployments.ts), [live API](../src/app/api/live/route.ts), [Insights](../src/components/app/Audit.tsx) and [Goldsky filters](goldsky-bsc.yaml) were scoped to existing contracts at review time. Key streams, grants and payment IDs by chain, contract and local ID. Preserve V1 and V2 links. Test simultaneous V2 and Next records with the same local ID. Never replace V2 globally.
- **Client recovery.** Present the calculated refund separately from the actual permitted refund. Restrict retries to a stopped Next stream and its sender. Never infer a positive payment from a successful event. Existing V1 and V2 contracts gain no retry capability.
- **Recipient support.** Safe mint checks the initial receiver. Standard inherited transferFrom still permits transfers without an ERC-721 callback. Prefer safeTransferFrom and verify contract recipients can manage the entitlement. Confirm the product accepts the provisional 36,500-day bounds.
- **Reporting.** [Reporting.sol](Reporting.sol#L34) copies actual movement to a separate reporting handle. Grant selection requires sender ownership, increasing IDs and inclusive payment dates. On the real runtime, check a selected and unselected payment, revocation, expiry, and old versus new owner access after transfer. Historical ACL permissions and previously revealed values can persist. Scope revocation only addresses the delegated route.
- **Verification boundary.** Check chain ID, exact asset, deployed transaction input, real encrypted opening, permitted balances and operator revocation. Verify each with a fresh receipt or a documented existing journal. Keep the local arithmetic substitute out of the production compilation path.
