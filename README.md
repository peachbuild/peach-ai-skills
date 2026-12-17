# Peach AI Skills

Agent skills for integrating Peach products on Arc. Skills are organized by product capability, with explicit network boundaries. Each skill can be installed independently, including its `references/` directory.

| Product | Skill | Networks | Use it for |
| --- | --- | --- | --- |
| Aggregator | [arc-aggregator](skills/arc-aggregator/SKILL.md) | Arc Mainnet (`5042`) | Swap previews, Direct Allowance and Permit2 Witness integrations |
| Limit Order | [arc-limit-order](skills/arc-limit-order/SKILL.md) | Arc Mainnet (`5042`) and Testnet (`5042002`) | Fixed-price order drafts, status, partial fills and cancellation |
| DCA | [arc-dca](skills/arc-dca/SKILL.md) | Arc Mainnet (`5042`) and Testnet (`5042002`) | Recurring plan drafts, funding, tranche history and cancellation |
| Launchpad | [arc-launchpad](skills/arc-launchpad/SKILL.md) | Classic Mainnet (`5042`); legacy Classic RC2 on Testnet (`5042002`) | Token creation, curve trading, graduation and revenue claims |

These skills guide application development and review. They do not install a wallet, operate funds or provide a trading CLI or MCP server. SDKs are optional for direct HTTP or contract integrations.

## Install

From a clone of this repository:

```sh
npx skills add . --skill arc-aggregator --skill arc-limit-order --skill arc-dca --skill arc-launchpad
```

From GitHub:

```sh
npx skills add peachbuild/peach-ai-skills --skill arc-aggregator --skill arc-limit-order --skill arc-dca --skill arc-launchpad
```

Select only the skills you need. Alternatively, copy a complete skill directory into your agent's supported skills directory.

Example requests:

- "Use arc-aggregator to build an Arc Mainnet USDC swap preview."
- "Review our Arc Permit2 payer/executor flow and minimum-output checks."
- "Use arc-limit-order to prepare an unsigned limit buy and display partial fills."
- "Use arc-dca to preview seven daily buys and show the cancellation options."
- "Use arc-launchpad to implement Classic token creation with an initial buy."

## Compatibility and sources

| Skill | Verified package | Interface |
| --- | --- | --- |
| `arc-aggregator` | `@masterpeach/arc-aggregator-sdk@1.4.0` | [Mainnet HTTP API and Router V2](skills/arc-aggregator/references/http-api.md) |
| `arc-limit-order` | `viem@2.55.10` | [Intent V2 Limit API and Settlement V2](skills/arc-limit-order/references/integration.md) |
| `arc-dca` | `viem@2.55.10` | [Intent V2 DCA API, Manager and RecurringOrderHandler](skills/arc-dca/references/integration.md) |
| `arc-launchpad` Classic | `@masterpeach/launchpad-sdk@1.0.1` | [Classic Mainnet root SDK and `/abi`](skills/arc-launchpad/references/networks-and-contracts.md) |
| `arc-launchpad` Pro | `@masterpeach/launchpad-sdk@0.0.0-experimental-20261120084328` | [Pro Testnet Core V7 and Distributor V2](skills/arc-launchpad/references/networks-and-contracts.md#pro-testnet-interfaces) |

Limit Order and DCA were checked on 2026-12-17. Aggregator and Launchpad were checked on 2026-12-10 with viem `2.55.10`. The complete Launchpad examples target Classic. See the [changelog](CHANGELOG.md) for the verification scope.

Arc Aggregator uses viem and the `https://api.peach.ag/arc` API. Mainnet and Testnet use separate network and contract configurations. Deployment addresses are dated documentation snapshots, not proof of current on-chain wiring.

All skills preserve confirmed minimum output through refreshes and require explicit review of changed terms. SDK acceptance limits are not recommended risk limits. See the [behavioral acceptance cases](tests/scenarios.md).

## Validate

Requires Node.js 20 or newer. Structure checks have no dependencies:

```sh
node tests/check.mjs
```

For typechecking and offline checks, install the pinned packages in a temporary consumer with install scripts disabled:

```sh
consumer_dir=$(mktemp -d)
npm install --prefix "$consumer_dir" --ignore-scripts --no-audit --no-fund --save-exact \
  @masterpeach/arc-aggregator-sdk@1.4.0 \
  @masterpeach/launchpad-sdk@1.0.1 \
  viem@2.55.10 typescript@5.9.2
node tests/check.mjs --consumer "$consumer_dir"
```

The checker compiles the exact TypeScript examples and runs offline assertions, including the order payloads, cancellation calldata and hashes compared against recorded contract views. Behavioral cases also require review of the resulting integration. The checks do not call a wallet, change API state or broadcast transactions. The order references describe the separate public read-only network checks.

## License

[MIT](LICENSE) © 2026 giveuonepeach.
