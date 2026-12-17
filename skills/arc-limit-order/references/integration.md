# Limit Order integration

Checked **2026-12-17**. The [Peach Arc Limit page](https://www.peach.ag/arc/limit) uses `/intent-v2/limit` and signs EIP-712 `Intent` with domain name `PeachIntentSettlementV2`, version `1`. The `min_buy_amount` field holds the required output for a full fill.

## Networks and sources

| Network | RPC | API prefix | Settlement V2 |
| --- | --- | --- | --- |
| Arc Mainnet `5042` | `https://rpc.mainnet.arc.io` | `https://api.peach.ag/arc/intent-v2` | `0x3891323c03f55BB4067aC0908817F14E981E81d5` |
| Arc Testnet `5042002` | `https://rpc.testnet.arc.io` | `https://api-arc.cipheron.org/intent-v2` | `0x32EB3cEab6D50531992c671D9D8eE8e4Fd499bca` |

Both use Permit2 `0x000000000022D473030F116dDEE9F6B43aC78BA3`. Select explicitly. The frontend chooses the API by base URL, with no `chain_id` query. Confirm the RPC chain and the Settlement's `permit2()` binding before preparing wallet actions. Use Arc USDC's six-decimal ERC-20 interface `0x3600000000000000000000000000000000000000` when that is the user's selected asset. Native gas USDC has 18 decimals and the native sentinel is rejected by this order API. Verify each token address and `decimals()` on the selected chain.

- Frontend deployment `dpl_7bRfJmqbvJ3aqVKUpnGuEh9rerbj`. The network/API chunk SHA-256 is `7e9b05af933cbc4e7a9193b3fc9605ec96e08b81213843479d3a9eb3073feb3b`. The shared wallet flow constructs both order signatures and JSON bodies. [Network and HTTP chunk](https://www.peach.ag/_next/static/immutable/chunks/3z-xyllkhawz4.js), [wallet flow chunk](https://www.peach.ag/_next/static/immutable/chunks/2wrh7z1_3hyww.js).
- Arc service reference `d41e533eda9546501db68b204f1ed00e2629f9cd`, `intent-api-v2` workspace package `0.1.0`. Use the Arc handler and contract to resolve conflicting BSC examples in the shared guide. [Arc create handler](https://git.techpilots.org/arc/arc-intent-order/-/blob/d41e533eda9546501db68b204f1ed00e2629f9cd/crates/v2/api/src/handlers/create_intent_v2.rs), [Settlement V2 contract](https://git.techpilots.org/arc/arc-intent-order/-/blob/d41e533eda9546501db68b204f1ed00e2629f9cd/contracts/src/v2/PeachIntentSettlementV2.sol), [frontend interface guide](https://git.techpilots.org/arc/arc-intent-order/-/blob/d41e533eda9546501db68b204f1ed00e2629f9cd/docs/frontend-api-integration.md).
- The [published Arc Aggregator SDK 1.4.0](https://www.npmjs.com/package/@masterpeach/arc-aggregator-sdk/v/1.4.0) covers swaps. The two similarly named [limit-order-sdk](https://git.techpilots.org/peach/limit-order-sdk/-/tree/6bb121a6275590c189248638d15975290f657c94) and [limit-order](https://git.techpilots.org/peach/limit-order/-/tree/1ed1c8aa9447ab42a496158a7ff0475c26dc20ba) repositories contained only initial READMEs. The separate [Peach Intent Order repository](https://git.techpilots.org/peach/peach-intent-order/-/tree/405a4040548341f7919abea42c3e58e1cf27c075) is the BSC lineage. No public order-specific SDK was identified. Use direct HTTP and viem. Keep older V1 contracts and price fields separate.
- Mainnet block `36826567` and Testnet block `77797133` returned the expected chain IDs, deployed bytecode and Permit2 binding. The Settlement's `hashIntent` matched viem for a synthetic message on both chains. Public API reads returned expected empty-list and empty-activity shapes, zero reservations for the synthetic owner, and 404 for a missing short ID. The API's deployed image revision was unavailable. [Arc network guide](https://docs.arc-scan.io/docs/explorer).

## Prepare and fund

1. Choose the base asset and the quote asset, and display the price as **quote units per one base unit**. For a buy, spend quote and require at least `spend / price` base. For a sell, spend base and require at least `spend * price` quote. Convert the required output to raw units and round it up. Use base/quote decimals in the conversion and reject excess input precision. For example, buying base with 100 USDC at a maximum of 2 USDC/base gives a floor of 50 base units. Selling 50 base at a minimum of 2 USDC/base gives a floor of 100 USDC, or `100000000` raw USDC. The [price helper](examples.md) uses integer arithmetic in both directions.
2. Confirm the owner, recipient, both token addresses, exact raw spend, raw minimum received, activation and expiry. Times are Unix **seconds**. Use a fresh random 32-byte salt and an unused owner nonce. `max_slippage_bps` is a later price-validation input and does not replace the signed minimum. The Arc handler accepts integers from `0` through `9999`; use the application's tighter limit. Check the pair against token policy. For UI-scaled balances, follow the guide's token-multiplier conversion and still send raw integers as decimal strings.
3. Read `GET /tokens/required-amount?owner=…&token=…` under the Intent prefix. Its totals include other Limit and DCA obligations and expose pending-only totals separately. The per-product `GET /limit/tokens/available-balance` and `GET /dca/tokens/available-balance` return `reserved_amount`. Read the wallet's actual ERC-20 balance via RPC and keep the service hold and on-chain balance separate. Allow for both products' pending reservations and the new order, and review exactly which existing orders an approval change affects.
4. Check `ERC20.allowance(owner, Permit2)` and `Permit2.allowance(owner, sellToken, SettlementV2)`. Both must cover the required raw amount. The Permit2 allowance is a uint160 and its uint48 expiration must cover order expiry. Any approval belongs to the confirmed sell token only. If a wallet flow needs approval, its calls are ERC-20 `approve(Permit2, amount)` and Permit2 `approve(sellToken, SettlementV2, amount, expiration)`. Request the smallest amount and duration that preserve confirmed obligations. Re-read after confirmation. `permit2_sig` is a compatibility field and does not establish on-chain allowance.
5. The [unsigned example](examples.md) binds the POST body to the EIP-712 message. Compare the digest with the original draft if a response is uncertain. In the wallet application the owner must explicitly confirm, then sign the exact typed data. Create uses `POST /limit` with `signature` and returns `201` with `intent_id`, `intent_hash` and status `AVAILABLE`. This acknowledges an order, with no fill implied.

## Read and reconcile

Paths below are relative to the network's Intent prefix.

| Read | Endpoint and key fields |
| --- | --- |
| Owner list | `GET /limit?owner=…&type=open` or `type=history`. Optional `token`, `category=All/Filled/Cancelled/Expired` and `limit` up to 200. |
| Pagination | Send the returned `next_cursor.created_at`, `intent_id` and `version` as `cursor_created_at`, `cursor_intent_id` and `cursor_version`. The history timestamp represents update time. On `cursor_version_required` start at the first page. |
| Detail | `GET /limit/{id}` accepts an original UUID or the public short `L-…` ID. Keep the returned UUID for later calls. `GET /orders/{order_id}` accepts the short ID. |
| Activity and fills | Read-only `POST /limit/activity/batch` with `{"intent_ids":["<UUID>"]}`, up to 100. Use `activity_by_intent_id`. Read `settlement_facts` fill amounts, chain ID, transaction hash and log index for fills. Check transaction receipts and matching logs when on-chain confirmation matters. |

`AVAILABLE`, `SETTLING`, `FILLED`, `EXPIRED`, `CANCELLED` and `FAILED` are current statuses. Retain unknown strings and display the actual `filled_sell_amount` and `filled_buy_amount`. A partial fill can still show `AVAILABLE` or `SETTLING`. Each fill's signed prorated floor rounds up as `ceil(minBuyAmount * fillSellAmount / sellAmount)`. A list result, quote or HTTP success alone does not establish chain settlement.

Safe public list example with a synthetic address:

```sh
curl --fail-with-body --get 'https://api.peach.ag/arc/intent-v2/limit' \
  --data-urlencode 'owner=0x1111111111111111111111111111111111111111' \
  --data-urlencode 'type=open' --data-urlencode 'limit=1'
```

## Cancel and handle errors

Fetch fresh detail and check the owner, status, UUID, hash and chosen chain. After explicit user confirmation, an application wallet can sign the raw 32 bytes of `intent_hash` with EIP-191 and use `DELETE /limit/{intent_id}` with JSON containing `signature`. API cancellation updates scheduling. If `chain_cancel_recommended` is true or prior authorization must be invalidated on-chain, the owner can separately confirm a Settlement V2 call to `cancelNonce(uint256)`. This invalidates remaining Intents for the same owner and nonce. Confirm the original nonce against the Intent digest first. Check the successful receipt and nonce state, then poll detail and activity as indexing catches up. The contract exposes `cancelledNonces(owner, nonce)`. Either cancellation can race an already submitted or included fill. Revoking Permit2 affects other orders sharing the allowance.

Treat `400 invalid_order_id`, `bad_signature` and invalid amounts as input or signature problems. Read back on `404` or terminal `409`. For insufficient balance, allowance, blocked assets or unavailable policy/funding checks, report the specific condition and refresh state before any new wallet decision. Preserve the order's economic terms through retries. The public read-only probes used synthetic IDs. The examples verify unsigned construction and do not exercise creation, wallet signatures, cancellation or on-chain fills.
