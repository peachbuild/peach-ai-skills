# Changelog

## Arc Limit Order and DCA — 2026-12-17

- Add independently installable Intent V2 skills for fixed-price limits and fixed-sell recurring plans on Arc Mainnet and Testnet. Cover unsigned creation, funding, order status, partial fills or executions, and API and on-chain cancellation preparation.
- Check published frontend routing, Arc service source and contract views. Probe public lists, activity, DCA executions, funding reads and missing-order responses with synthetic identifiers. Compile and check exact request drafts and cancellation calldata offline.

## Arc interface refresh — 2026-12-10

- Document Mainnet Router V2 Direct, Permit2 and Merge Swap endpoints, including request formats, optional pool identifiers, legacy V1 compatibility, and the SDK's `v=1001500` query value. Verify public status, preview and quote responses. Check Permit2 POST and Merge Swap request serialization offline.
- Pin Launchpad Pro's npm experimental release and document the `/v2` and `/v2/abi` interfaces. Verify the Core V7 and Distributor V2 presets via Testnet RPC at block `76595541`.

## Arc skills refresh — 2026-12-10

- Verify examples against Arc Aggregator SDK 1.4.0. Separate the V1 legacy preview/Router from V2 Direct Allowance and Permit2, and document Merge Swap, single-input partial fills, and Circle Unified Account.
- Verify Classic examples against Launchpad SDK 1.0.1. Separate Classic Mainnet and the legacy Classic Testnet preset from experimental Pro; document the one-raw-unit minimum output floor and update the RPC-only client setup.
- Check SDK request routing and slippage changes offline. Probe only public Aggregator Mainnet status and a legacy quote; no approval, live execution or contract deployment verification.

## Arc skills baseline — 2026-10-28

- Publish the English `arc-aggregator` and `arc-launchpad` skills in `peachbuild/peach-ai-skills`, grouped by product with explicit network scope.
- Retain the Arc skills' dated deployment references and original verification boundaries from `peachbuild/peach-arc-skills` commit `a1aaa72`.
- Include exact TypeScript example compilation, offline checks and behavioral acceptance cases for both Arc skills. These checks do not establish live deployment compatibility or on-chain execution.
- Document Arc Aggregator's exact-input-only support and current swap endpoints without caller-supplied `v`, as clarified on 2026-10-23.

The following release record comes from the original Arc skills repository; its validation results apply to the stated date.

## 1.0.0 — 2026-09-15

### Added

- English `arc-aggregator` skill for Arc Mainnet quotes, SDK/HTTP integration, Direct Allowance and Permit2 Witness execution.
- English `arc-launchpad` skill for Arc Mainnet and Testnet creation, curve trading, graduation, Holder Fee Sharing and revenue/recovery workflows.
- Task-specific references with network/contract mappings and compatibility checked against both SDK packages at version `1.0.0`.
- Slippage and confirmed minimum-output checks, fee rounding, approval targets, transaction validation, expiry handling and closing-buy refund guidance.
- Five complete TypeScript examples, offline checks and behavioral acceptance cases.

### Validation

- Skill structure and relative links validated; all TypeScript examples compiled and offline assertions passed.
- Read-only Mainnet API status and RPC chain identity checked. Live routes and transaction execution were not tested; full Launchpad deployment verification encountered HTTP failures.
- Launchpad SDK 1.0.0 accepts up to 50% slippage. Integrations must retain their stricter application limits and must not automatically widen tolerance.
