# Underflow privacy review

28 December 2026 · Debian repository at commit `21ed161` · Independent AI review of the checked-in design and local code

**Decision.** A separate UnderflowNext deployment for valueless BSC testnet assets is reasonable with test identities and no sensitive labels. This review does not clear production use, real payroll data or an automatic switch from the existing escrows. It provides no external audit certification.

## Findings and acceptance checks

1. **High for real data — Offchain copies can outlive authorization.** The Goldsky BSC transform selects `zama_amount`, `zama_delegator` and `zama_error` into the private table (`contracts/goldsky-bsc.yaml`, lines 16–36). The web receipt view excludes those fields (`contracts/index.sql`, lines 4–22). The schema describes separate roles but provides no evidence of effective deployed privileges, retention periods, backup disposal or access logging. Revoking delegation cannot remove copies already stored. For metadata recovery, select only receipt identifiers and ciphertext handles. Before handling real records, verify that the web role can read the receipt view and cannot read raw data, write or inherit owner access. Document deletion, backup and log retention, and test that replay cannot restore expired private fields. Keep authorization for financial exports separate from metadata exports.

2. **Medium — A failed refresh can leave private values on screen.** In `src/components/app/Workspace.tsx` lines 93–125 and 256–258, a reveal checks ownership and wallet identity before display. Automatic refresh failure clears the public snapshot but leaves the private snapshot and claim state intact. The status region at lines 362–365 can still render the earlier values until the timer or another hide event fires. A refresh showing a new owner also leaves the previous snapshot. Invalidate outstanding reveals and clear the displayed secret, withdrawal limit and claim state on refresh failure, changed ownership or changed stream. Verify with a delayed reveal, a failed automatic refresh and a transfer during a visible session. Ensure no old total or enabled withdrawal action survives. This is a display issue. It does not establish that another wallet can decrypt the record.

3. **Medium — NFT ownership changes transfer financial visibility.** UnderflowNext grants each owner the funded and cumulative paid handles (`contracts/UnderflowNext.sol`, lines 72–88 and 154–164). No prior access is withdrawn by this code. The new owner can see totals including earlier payouts. Former owners may retain use of previously authorized ciphertexts even if they never viewed them. The transfer prompt at `Workspace.tsx` line 317 already warns of historical access. Add the new owner's visibility to both transfer and transferable-stream creation disclosures. Test with distinct old and new owner permits before and after another withdrawal, and record which historical and fresh handles are readable. Avoid promising erasure or retroactive secrecy.

4. **Medium — Explain token-wide delegation wherever users compare it with report grants.** `Workspace.tsx` lines 182–187 and 399 explain the one-hour cUSDCMock delegation, including eligible historical transfers and balances. The narrower wording in `src/app/docs/page.tsx` lines 178–195 mentions transfers. State that the delegation can include balances and past transfers, while a report grant covers specific payment copies. Revoking one does not terminate the other. Exercise expiry and revocation independently, including a wallet with overlapping participant rights.

5. **Low — Shared-device records persist.** Device-local audit labels and pending unwrap hashes are keyed to wallets (`src/components/app/Audit.tsx`, lines 45 and 126, and `Unwrap.tsx`, lines 15–17, 34 and 60). A disconnect does not delete them. Use fictional labels and describe how to remove stored labels without losing pending recovery hashes. Demo storage is readable, as disclosed in `src/app/docs/page.tsx` line 218. Use fictional data there too.

## What the code protects

- The NFT metadata generator at `contracts/UnderflowNext.sol` lines 166–177 includes stream ID and lifecycle state. Wallets, rights, schedules, grant selections, transaction timing and refund retries are observable on chain. A settlement event alone cannot establish a positive payment.
- `contracts/Reporting.sol` lines 34–55 create a separate encrypted copy for each payment and assign selected copies to a dedicated report scope. The client rechecks the reader's grant after decryption and polls displayed reports every five seconds (`Audit.tsx`, lines 73–109). Revocation can take time to reach an already displayed report.
- The four public API routes under `src/app/api` set `Cache-Control: no-store`. The reviewed projections return public metadata, including public Launch targets and outcomes. Matching uses ciphertext handles internally. Wallets, timestamps, public wrapping or redemption and a fully subscribed target can still reveal relationships or allow an amount to be inferred.

## Evidence and limits

Two offline synthetic receipt checks passed with Node 22.23.4 and the repository's TypeScript reconciliation functions. Each fixture supplied a matched confidential transfer followed by a refund event, with a sentinel in the input row's raw amount, delegate and error fields. Each function returned one record. Neither the sentinel nor the ciphertext handle appeared in either serialized result.

| Function | Returned fields in the fixture |
| --- | --- |
| `matchActivity` in `src/lib/settlement.ts` | beneficiary, block, hash, id, kind, log |
| `reconcileLaunch` in `src/lib/launch-receipts.ts` | asset, block, hash, id, kind, log, wallet |

These checks cover two pure projection paths. The review did not inspect credentials, production database roles, service logs or backups, send transactions, test a live decryption permit or assess the underlying cryptography. Findings refer to the baseline commit. Recheck any changes to the candidate, disclosure copy and display logic before broader use.
