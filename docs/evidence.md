# Verify the BSC testnet demonstration

All records below are historical transactions on chain 97. No new signature, token approval or deposit is needed. Block explorers can confirm transactions and addresses. The private amounts in the recording come from authorized test reads.

## The recorded stream

The dashboard assigns a public ID across escrow versions. [Stream 3](https://underflow.questn.uno/app/streams/3) maps to **V2, local ID 1**. The newer Next escrow has its own numbering. See the [router](../src/lib/deployments.ts).

| Step | BscScan testnet receipt | What to inspect |
| --- | --- | --- |
| Open | [Create stream](https://testnet.bscscan.com/tx/0x50f2c52f0be180d23eb38ed0bc9ce01438cf48066a61b924247fa666e5eb0eea) | V2 destination and stream creation |
| Withdraw 1 | [Block 149953128](https://testnet.bscscan.com/tx/0xa7062ebce895f97a2a126c841bb8e25a7b36cb1f8291a5d83f8a5299d6a98d34) | Payment 1 and confidential transfer |
| Withdraw 2 | [Block 149953144](https://testnet.bscscan.com/tx/0xae204243a18fe7a77caada728ce91f2da42b9dc1f747f1920da153febfaff3e8) | A separate payment for the same stream |
| Delegate | [Grant 1](https://testnet.bscscan.com/tx/0x153aa12f61c7afa9efee0bf81b12f850ff658df9bac1df19a0443fcf99ba670e) | A limited selection covering payment 1 |
| Revoke | [End the grant](https://testnet.bscscan.com/tx/0x40b89637910844221c2cbe31d3e887ef1232494eb8f77398f7a88d40757a8ae7) | Revocation before the original expiry |

The recorded test split one cUSDCMock into **0.35** and **0.65**. Those numbers cannot be inferred directly from the receipt fields. The video distinguishes prior decryption results from local access tests. The grant is already revoked. [Reporting.sol](../contracts/Reporting.sol) describes how a separate scope delegates reads without granting transfer rights.

Compare the [public reconciliation response](https://underflow.questn.uno/api/settlements?tx=0xa7062ebce895f97a2a126c841bb8e25a7b36cb1f8291a5d83f8a5299d6a98d34) with the first withdrawal. The service matches the indexed event to the receipt. Its response is not proof of the plaintext amount.

## Other end-to-end runs

- [Two-recipient treasury payroll](../contracts/p2/treasury-payroll.json) records a [deposit](https://testnet.bscscan.com/tx/0x43342c40263d6bd20b289d911fbd71ba11ce5abad683be76e24893d8b5a47b1c), two reviewer votes and separate withdrawals. Open the hashes under `tx` on BscScan testnet. A token approval revocation is distinct from a payroll refund.
- [Treasury validation](../contracts/p2/treasury-validation.json) covers the approval and refund paths. [Milestone validation](../contracts/p2/milestone-validation.json) records the independent grant tests. These use different contracts from the personal stream in the video.

## Deployment registry

| Role | BSC testnet address |
| --- | --- |
| V1 routing anchor | [0xd04101d084eFE669b44b213C76e15D11A0D08b57](https://testnet.bscscan.com/address/0xd04101d084eFE669b44b213C76e15D11A0D08b57) |
| V2 recorded stream | [0xe2ba6f6dc8b92ee20467455e0753678acb4d05b2](https://testnet.bscscan.com/address/0xe2ba6f6dc8b92ee20467455e0753678acb4d05b2) |
| Next escrow | [0x49fc14e6c905dad517d6eb770e14b7e316410b92](https://testnet.bscscan.com/address/0x49fc14e6c905dad517d6eb770e14b7e316410b92) |
| Milestone vault | [0x8e3FD986e297E10ecb47180dA570A6490f581C36](https://testnet.bscscan.com/address/0x8e3FD986e297E10ecb47180dA570A6490f581C36) |
| Team treasury | [0x1b020B428313CA60c65bbC5685205cCa5cB7ba2d](https://testnet.bscscan.com/address/0x1b020B428313CA60c65bbC5685205cCa5cB7ba2d) |
| Test token | [0xbD875FBC6048461f703691793049Da082CeF9e78](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
