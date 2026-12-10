# Mainnet configuration and contracts

Checked: **2026-12-10**. Verified package: **`@masterpeach/arc-aggregator-sdk@1.4.0`**, with `viem@2.55.10`.

Sources: [SDK source repository](https://github.com/peachbuild/arc-aggregator-sdk), [Client configuration](https://docs.peach.ag/documentation/arc/aggregator/core-features/api-configuration-cancellation-and-errors), [contract addresses](https://docs.peach.ag/documentation/arc/aggregator/contract-address), [published package](https://www.npmjs.com/package/@masterpeach/arc-aggregator-sdk/v/1.4.0).

## Network identity

| Setting | Required value |
| --- | --- |
| Chain ID | `5042` |
| RPC | `https://rpc.mainnet.arc.io` |
| API base URL | `https://api.peach.ag/arc` |
| Preview URL | `https://api.peach.ag/arc/router/find_routes` |
| V2 Direct quote and calldata URL | `https://api.peach.ag/arc/router/allowance/swap` |
| Router V2: Direct Allowance, Permit2 and Merge Swap | `0xb3401Af65D38cc51cAeC2DaC2D75cbC33525023d` |
| Router V1: legacy `swap()` and `find_routes` preview identity | `0x2528F3190603B85A155D48C31946703d71f921ED` |
| Canonical execution Permit2 | `0x000000000022D473030F116dDEE9F6B43aC78BA3` |
| USDC ERC-20 | `0x3600000000000000000000000000000000000000`, 6 decimals |

The published SDK exports `arcTestnet` and `ARC_TESTNET_CONFIG`, but no Mainnet preset. Its default API also points to Testnet. Supply the full Mainnet configuration; setting only RPC or only the API is insufficient. The SDK appends `/router/...`, so its base URL must not include `/router/find_routes`.

For this Mainnet SDK configuration the documented `ArcConfig.weth` value is the USDC ERC-20 interface. This does not enable native swaps. Read-only `ApiClient` previews do not need the field. Set `executionRouterAddress` for V2 and `legacyExecutionRouterAddress` only for the separate V1 flow. The status field `arc_router.execution_router_address` identifies V2; the legacy preview's `contracts.execution_router` identifies V1. Do not use the preview's address as a V2 spender.

## Execution contracts

The implementation and adapter snapshot below is **V1-era**. Do not use it to infer live V2 adapters or approval targets.

| Contract | Mainnet address | Integration role |
| --- | --- | --- |
| Legacy Router V1 proxy | `0x2528F3190603B85A155D48C31946703d71f921ED` | Swap `tx.to`, Direct approval spender, Router event emitter |
| Initial Router implementation | `0x7EE354a605bb693656EA2A08602f14122D39B024` | Implementation behind the proxy; no user approvals or submissions |
| Settlement module | `0xbF969bB9939Fbb0740F3620d65394b1ba19B21c4` | Router settlement internals |
| Uniswap V2 adapter | `0x6E29936F69a421C7F271edc1E514E7177eaACD5B` | `UNISWAPV2` execution |
| Uniswap V3 adapter | `0xA29a80C317173C82219DD3e6BecFCf47C779f82b` | `UNISWAPV3` execution |
| Uniswap V4 adapter | `0x2D1Bbf2A699F0c6cDd8aBA3E2154E81bAeC7b827` | `UNISWAPV4` execution |
| Launchpad adapter | `0x3Ac3C6BD0e8613c722CE5205b3c5b1a68ecE5CAc` | `LAUNCHPAD` execution |
| V4 PoolManager | `0x8366a39CC670B4001A1121B8F6A443A643e40951` | Shared V4 pool execution target |

Adapter deployment does not prove current provider availability or liquidity. Check `GET /router/status`, including `arc_router.chain_id` and `execution_router_address`, and obtain a fresh route. Missing or mismatched identity blocks an execution integration; do not infer it from the hostname.

Import the versioned `ARC_EXECUTION_ROUTER_V1_ABI` or `ARC_EXECUTION_ROUTER_V2_ABI`, `ERC20_ABI`, `ArcClient`, `ApiClient` and public types from the package root. The `./chains` subpath is for chain defaults; there is no legacy `./actions` entry point. Use the matching ABI to inspect `executePlan` calldata, not to reconstruct a plan from preview paths. The Router verifies the signed plan on-chain. Index V1 events from its documented deployment block `19609969`. Use the relevant deployment start and ABI for V2; signer configuration can change.

## Complete execution-client setup

Save this example as `aggregator-setup.ts`. It performs only reads and uses the official Mainnet configuration. The returned chain is also the chain to bind to the application's wallet; check the connected wallet's actual chain before submission.

```ts
// example: aggregator-setup.ts
import { createPublicClient, defineChain, getAddress, http } from "viem";
import { ApiClient, ArcClient, type ApiStatusData, type ArcConfig } from "@masterpeach/arc-aggregator-sdk";

export const API_BASE_URL = "https://api.peach.ag/arc";
export const EXECUTION_ROUTER = "0xb3401Af65D38cc51cAeC2DaC2D75cbC33525023d";
export const LEGACY_EXECUTION_ROUTER = "0x2528F3190603B85A155D48C31946703d71f921ED";
export const USDC_ERC20 = "0x3600000000000000000000000000000000000000";
export const mainnet = defineChain({
  id: 5042,
  name: "Arc Mainnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.mainnet.arc.io"] } },
});

export function assertMainnetStatus(status: ApiStatusData): void {
  if (status.arc_router.chain_id !== mainnet.id ||
      getAddress(status.arc_router.execution_router_address) !== getAddress(EXECUTION_ROUTER)) {
    throw new Error("API chain or Execution Router does not match Arc Mainnet");
  }
}

export async function createMainnetClient() {
  const config = {
    chainId: mainnet.id,
    rpcUrl: mainnet.rpcUrls.default.http[0],
    executionRouterAddress: EXECUTION_ROUTER,
    legacyExecutionRouterAddress: LEGACY_EXECUTION_ROUTER,
    weth: USDC_ERC20,
  } satisfies ArcConfig;
  const publicClient = createPublicClient({ chain: mainnet, transport: http(config.rpcUrl) });
  const api = new ApiClient({ baseUrl: API_BASE_URL, chainId: mainnet.id });
  const [rpcChainId, status] = await Promise.all([publicClient.getChainId(), api.getStatus()]);
  if (rpcChainId !== mainnet.id) throw new Error("RPC is not Arc Mainnet");
  assertMainnetStatus(status);
  const arc = new ArcClient(config, publicClient, { api: { baseUrl: API_BASE_URL } });
  return { arc, publicClient, chain: mainnet };
}
```

On the check date, the public RPC reported chain ID `5042`. Mainnet status, the legacy preview and the V2 quote endpoints returned their expected Router identities. See [HTTP API](http-api.md) for the verified request scope.
