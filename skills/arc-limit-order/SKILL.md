---
name: arc-limit-order
description: Build or review Peach Arc fixed-price limit-order integrations using Intent V2. Use for buy and sell price direction, order drafts, Permit2 funding, order status, partial fills and cancellation on Arc Mainnet or Testnet. Wallet actions stay with the application user.
---

# Arc Limit Order

Help developers implement and review fixed-price limit orders on Arc Mainnet (`5042`) or Arc Testnet (`5042002`). Respond in the user's language.

| Task | Reference |
| --- | --- |
| Pick the correct deployment, query orders and fills, handle funding and errors | [Intent V2 integration](references/integration.md) |
| Build a price floor, an unsigned Intent, or a cancellation request | [TypeScript examples](references/examples.md) |

- Bind the wallet, RPC, API and Settlement V2 to the chosen chain. The spot Aggregator Router has a different contract and API.
- Confirm the spend token, raw spend amount, receive token, recipient, **positive whole-order minimum received**, fee policy and expiry. A limit buy sets a maximum quote per base, and a limit sell sets a minimum quote per base. Preserve the confirmed floor across refreshes and round required output up.
- Read raw token balances, both Permit2 allowances and existing Limit plus DCA reservations before preparing a wallet approval. Verify each spender and expiration. Show the user the exact allowance change and its effect on other open orders.
- Get explicit user confirmation before the application's wallet approves, signs or sends anything. Keep signatures inside the intended wallet and API flow. The agent prepares and reviews only.
- Query the original order before retrying an uncertain submission. Track partial fills independently of status. Distinguish API cancellation from on-chain nonce invalidation and reconcile any fill racing cancellation.
