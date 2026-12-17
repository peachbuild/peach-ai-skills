---
name: arc-dca
description: Build or review Peach Arc dollar-cost averaging and scheduled recurring swaps using Intent V2 DCA Plans. Use for plan drafts, total and per-tranche amounts, interval and expiry, Permit2 funding, execution history and cancellation. Wallet actions stay with the application user.
---

# Arc DCA

Help developers implement and review fixed-sell recurring plans on Arc Mainnet (`5042`) or Arc Testnet (`5042002`). Respond in the user's language.

| Task | Reference |
| --- | --- |
| Pick the deployment, check funding, query plans and executions, handle cancellation | [DCA integration](references/integration.md) |
| Build an unsigned Plan, or prepare API and on-chain cancellation | [TypeScript examples](references/examples.md) |

- Confirm the sell and buy ERC-20 tokens, recipient, exact total spend, number of tranches, effective per-tranche spend and minimum received, first due time, interval and expiry. Show UTC times and the chosen network. Reject silent rounding of the total or a schedule whose last due time reaches expiry.
- A due time makes the next serial tranche eligible. Funding, price protection, routing and the preceding tranche can delay execution. A displayed `price_condition` is metadata. The signed `staticInput` carries the on-chain price floor.
- Fund for the entire new plan plus existing Limit and DCA reservations. The DCA Manager verifies the signature. Settlement V2 spends through Permit2. Read and validate balances and both allowances against the confirmed terms.
- Get explicit user confirmation before the application's wallet approves, signs or sends anything. The agent prepares and reviews only. Read back the actual plan and execution data before classifying the result.
- API cancellation suppresses scheduling. Use the original signed Plan to prepare on-chain invalidation when needed and reconcile in-flight tranches. Any replacement requires fresh confirmation.
