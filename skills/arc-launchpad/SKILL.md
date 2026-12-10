---
name: arc-launchpad
description: Build or review Peach Arc Launchpad integrations for Classic on Arc Mainnet and distinguish it from experimental Pro on Testnet. Use for slippage and initial-buy safety, token creation, curve trading, graduation, Holder Fee Sharing, revenue claims and event indexing; this is development guidance, not autonomous token launching or trading.
---

# Arc Launchpad

Use `@masterpeach/launchpad-sdk@1.0.1` with the root SDK and `/abi` exports for **Classic on Arc Mainnet (`5042`)**. Select the stable package's legacy Classic RC2 Testnet preset only for existing Classic fixtures or integrations. For **Pro on Arc Testnet (`5042002`)**, pin `@masterpeach/launchpad-sdk@0.0.0-experimental-20261120084328` and use its `/v2` and `/v2/abi` exports for Core V7 and Distributor V2. These interfaces use the selected chain's RPC and contract ABI. See [Networks and contracts](references/networks-and-contracts.md) for the matching presets and verification calls.

## Read for the current task

| Task | Reference |
| --- | --- |
| Select a network, verify deployment, obtain ABIs and contract roles | [Networks and contracts](references/networks-and-contracts.md) |
| Classic slippage, initial-buy minima, launch economics, Holder creation or curve trades | [Creation and trading](references/creation-and-trading.md) |
| Classic graduation, fees, Partners, Holder claims, vesting, recovery or indexing | [Graduation and revenue](references/graduation-and-revenue.md) |
| Pro creation, trades and revenue strategies | [Pro Testnet interfaces](references/networks-and-contracts.md#pro-testnet-interfaces) and [Pro feature guides](https://docs.peach.ag/documentation/arc/launchpad/launchpad-pro/core-features) |

Use the [official overview](https://docs.peach.ag/documentation/arc/launchpad) and the feature links in these references for task-specific details. GitBook pages also have `.md` versions. Do not load every feature guide for an ordinary creation or trade integration.

## Safety checks come first

- Preserve positive confirmed output minima for initial buys and curve trades through quote refresh, approval, preparation and submission. A closing buy has a **proportional** minimum and refund; do not advertise it as an unconditional absolute output guarantee.
- Validate slippage with SDK `assertSlippage` / `applySlippageToMinimumOut`; the stable SDK rejects more than `5000` bps (50%). Preserve the application's stricter risk policy when upgrading from the former 10% SDK ceiling. Show net received, fees, snipe tax and price impact separately; 50% is not a recommended tolerance.
- Changed economics, reduced minima, expired deadlines or failed validation/simulation block the current attempt. Never automatically widen slippage, zero `minInitialTokenOut` for an active buy, clear `expectedEconomics` or bypass preparation to make it pass.
- Before wallet actions, verify network/account, asset decimals, actual spender, recipients and current lifecycle. Keep prepared requests intact and reconcile successful receipts. Emergency redemption has no on-chain minimum-output argument; disclose that limitation.

## Integration invariants

- Select the product and network explicitly. Do not treat the Classic RC2 examples as Pro tutorials. Never change only the chain ID while retaining another network's deployment.
- Match the SDK to the current contract wiring. Run `verifyLaunchpadDeployment` for Classic, or `verifyLaunchpadV2Deployment` for Pro Core and `verifyLaunchpadProDistribution` for Pro revenue sharing. Resolve any mismatch against the full deployment before preparing a transaction.
- Check launch permissions and on-chain economics before creation. Keep a nonzero `expectedEconomics` tied to the creator's confirmed terms; never fall back to an unchecked commitment.
- For Classic creation, select the spender for the chosen Factory or Forwarder operation. Pro revenue-sharing creation uses the Pro Revenue Forwarder. Curve trades approve the token's own `BondingCurve`, resolved from its Factory.
- Validate launch-token membership before reading a launch record. Use a common `blockNumber` for related mutable reads. Amounts are `bigint`; gas and ERC-20 USDC have different decimal scales.
- `prepare*` validates/simulates, `send` broadcasts, and `wait` must return `status === "confirmed"`. Pass confirmations explicitly and preserve prepared requests and gas headroom.
- `graduationReady` closes curve trading even before a sweep. Sweep, pool creation and Aggregator availability are separate conditions. An automatic-graduation failure does not necessarily fail the buy or creation.
- On Mainnet, use `arc-aggregator` if installed for post-graduation swaps; otherwise follow the official Aggregator docs. On Testnet, follow the documented V4 integration. This repository's Aggregator skill never serves Testnet.

Generate application code with wallet actions controlled by that application's user. This skill does not authorize the agent to launch tokens, change protocol configuration or operate funds on the developer's behalf.
