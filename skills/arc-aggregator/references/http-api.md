# Arc Mainnet HTTP API

Checked **2026-12-10** against `@masterpeach/arc-aggregator-sdk@1.4.0`, the public contract docs and Mainnet responses. Live checks covered status, preview, both V2 Direct paths, both V2 Permit2 quote paths, V1 Permit2 preparation, and V2 Merge Swap GET and POST. The Permit2 build request was checked offline. The live calls obtained quotes and calldata without payer signatures, approvals, simulation or transaction submission.

## API and Router versions

The Mainnet base URL is **`https://api.peach.ag/arc`**. The public OpenAPI schema has `info.version: 1.0.0`, and its Swap, Prepare and Build pages describe Router V1. For V2, use the endpoint mapping below and the contract address reference. Send `chain_id=5042` in the query on every request, including POST. Omit `v` in direct HTTP requests. SDK 1.4.0 sends `v=1001500` on single-input quote requests for compatibility. The URL path selects the Router version.

[Public OpenAPI reference](https://docs.peach.ag/api-reference/arc-aggregator/swap.md) · [Router versions and addresses](https://docs.peach.ag/documentation/arc/aggregator/contract-address#execution-routers) · [Published SDK](https://www.npmjs.com/package/@masterpeach/arc-aggregator-sdk/v/1.4.0)

## Endpoints

| Method and path | SDK method | Result |
| --- | --- | --- |
| `GET /router/status` | `ApiClient.getStatus()` | Providers, indexing state, router identity and fee policy |
| `GET /router/find_routes` | `findRoutes(...)` | Indicative quote; no transaction, plan or payer signature |
| `GET /router/allowance/swap` | `allowanceSwap(...)` | Router V2 Direct Allowance quote and `executePlan` calldata |
| `GET /router/swap/allowance` | `swapAllowance(...)` | Equivalent V2 Direct Allowance path |
| `GET /router/permit2/swap` | `permit2Swap(...)` | V2 Permit2 quote and empty-signature template for local completion |
| `GET /router/swap/permit2` | `swapPermit2(...)` | V2 Permit2 Witness preparation |
| `POST /router/swap/permit2/build` | `swapPermit2Build(...)` | Complete the frozen quote from `GET /router/swap/permit2` |
| `GET/POST /router/allowance/merge_swap` | `getMergeSwapAllowance(...)` | V2 ordered Direct Allowance batch with `executeMergeSwap` calldata |
| `GET/POST /router/merge_swap/allowance` | `mergeSwapAllowance(...)` | Compatible V2 Merge Swap path |
| `GET /router/swap` | `swap(...)` | Legacy Router V1 Direct Allowance |
| `GET /router/swap/prepare`, `POST /router/swap/build` | Legacy HTTP only | Router V1 Permit2 prepare/build pair |

Use the V2 endpoints for new integrations. The deprecated `ApiClient.swapPrepare()` and `swapBuild()` names call the V2 pair in SDK 1.4.0. `ArcClient` adds execution validation on top of the HTTP client. [Direct Allowance](https://docs.peach.ag/documentation/arc/aggregator/core-features/direct-allowance) · [Permit2 Witness](https://docs.peach.ag/documentation/arc/aggregator/core-features/delegated-execution-with-permit2-witness)

## Request fields

Use exact input with `by_amount_in=true`. Encode booleans and numbers as text in query strings and use decimal strings for token amounts in both query strings and JSON. The HTTP service accepts positive amounts up to `2^128 - 1` per input.

| HTTP field | SDK field | Meaning |
| --- | --- | --- |
| `from`, `target` | Same names | Distinct input/output ERC-20 addresses |
| `amount` | `amount: bigint` | Positive input amount in raw token units |
| `chain_id` | `ApiClientConfig.chainId` | `5042` for Mainnet; put it in the URL query, including POST requests |
| `by_amount_in` | `byAmountIn` | Exact-input only; use `true` |
| `depth` | `depth` | Route depth; SDK sends `3` by default |
| `split_count` | `splitCount` | Route split setting; SDK sends `20`, not a promise of 20 paths |
| `providers` | `providers: string[]` | Optional comma-separated provider identifiers from status; omit for normal discovery |
| `executor` | `executor` | Required final transaction sender for execution requests |
| `payer` | `payer` | Direct defaults to and must equal `executor`. Permit2 requires a distinct payer |
| `recipient` | `recipient` | Direct defaults to `executor`. Permit2 requires an explicit recipient |
| `slippage_bps` | `slippageBps` | Integer 0–9999. The `ArcClient` default `50` means 0.5% |
| `deadline_secs` | `deadlineSecs` | Positive relative lifetime in seconds. `ArcClient` defaults to `120` for single-input swaps |
| `custom_fee_bps` | `customFeeBps` | Default `0`; bounded by active router policy; output fee |
| `custom_fee_receiver` | `customFeeReceiver` | Required for positive fee; nonzero, distinct from recipient and Router |
| `native_in`, `native_out` | `nativeIn`, `nativeOut` | Omit or `false`; Arc execution is ERC-20-only |

V2 supports an optional allowlisted bytes32 `partner_id` bound to the signed plan. Omit it for unattributed trades. A single-input preview or V2 execution request can opt into `partial_fill=true` when intentional. Treat `requested_amount_in`, `amount_in`, `unfilled_amount_in` and `is_partial_fill` as separate fields and use the signed actual input when authorizing. See [integration](integration.md) for the SDK's separate `allowPartialInput` option.

### Permit2 build

Send the `quote_id` from `GET /router/swap/permit2` and the matching payer signature as JSON to `POST /router/swap/permit2/build?chain_id=5042`.

```json
{
  "quote_id": "<fresh prepare quote_id>",
  "payer_signature": "<payer ECDSA signature for that prepared authorization>"
}
```

Use `signPayerAuthorization()` and `completePermit2Swap()` locally for a template from `GET /router/permit2/swap`. That response has `execution_status: "PAYER_SIGNATURE_REQUIRED"` and its `quote_id` cannot be used with the server build. Send signatures only in the build body where applicable, and keep them out of query parameters and logs. Expired artifacts require a new quote and signature.

### Direct Allowance example

Provide Mainnet ERC-20 addresses, an integer input amount and the intended executor address. This request constructs V2 calldata.

```sh
curl --fail-with-body --get 'https://api.peach.ag/arc/router/allowance/swap' \
  --data-urlencode "from=${FROM_TOKEN:?Set the input ERC-20 address}" \
  --data-urlencode "target=${TO_TOKEN:?Set the output ERC-20 address}" \
  --data-urlencode "amount=${AMOUNT_RAW:?Set a positive integer input amount}" \
  --data-urlencode "executor=${EXECUTOR:?Set the executor address}" \
  --data-urlencode 'chain_id=5042' \
  --data-urlencode 'by_amount_in=true' \
  --data-urlencode 'slippage_bps=50' \
  --data-urlencode 'deadline_secs=120'
```

Check the business code and validate the response before requesting wallet actions. For an indicative preview, use `GET /router/find_routes` with `from`, `target`, `amount`, `chain_id` and `by_amount_in`.

### Merge Swap request

Replace the single-input `from` and `amount` with the ordered `froms` array. Each item is `{"coin_type":"<ERC-20 address>","amount":"<raw integer>"}`. For GET, JSON-encode the array and URL-encode it once as `froms`. For POST, send the array and the order fields in the JSON body, with `chain_id=5042` in the URL. Use distinct input tokens and a different target. `split_count` is shared across all inputs. Read live enablement and limits from `arc_router.merge_swap`, then confirm the aggregate minimum in `tx.amount_out_min` and the signed input of each token before approval.

## Response interpretation

- Require both an HTTP success and a JSON envelope with `code: 200`; success data is under `data`. Handle malformed/non-JSON responses separately.
- Status exposes `providers`, `chainflows`, and `arc_router`. Check `chain_id === 5042`, `enabled` and the pinned V2 `execution_router_address`. `router_address` identifies V1. Read `circle_gateway_executor_address` and `circle_gateway_trade_deadline_buffer_secs` when using the separate Circle Gateway flow.
- Quote exposes `request_id`, `quote_ts`, `amount_in`, `amount_out`, `paths` and the legacy V1 `contracts.execution_router`. A path includes provider, adapter, pool identifier, currencies, direction, fees, per-leg amounts and optional `extra_data`.
- V2 Direct returns the quote and transaction together. Display gross `amount_out`, net `expect_amount_out`, and the already signed net minimum `tx.amount_out_min`. Check that `contracts.execution_router` and `tx.to` match the V2 Router. `tx.entrypoint` is `"executePlan"`.
- Two-request Permit2 preparation includes `quote_id`, `plan_hash`, roles, amounts, `amount_out_min` and `payer_authorization` (Permit2 owner/token/amount/nonce/deadline/Witness typed data). The single-request Permit2 response also carries an empty-signature template; it is not ready to submit.
- Build returns the transaction for that frozen artifact. SDK Direct/ready results expose `tx.amountOutMin` as `bigint`; a delegated prepared minimum is `BigInt(prepared.raw.amount_out_min)`.
- Amounts and nonces use arbitrary-precision integers. `quote_ts` and chainflow `update_at` are Unix milliseconds; plan and Witness deadlines are Unix seconds. `deadline_secs` is a duration, not an absolute timestamp.
- When present, `paths[].pool` is an address for V2/V3 pools or a bytes32 pool ID for V4. V2 execution quote paths can omit `pool` without the corresponding `apikey`. Use the signed plan and calldata for execution validation.

The SDK sends optional `apiKey` as `apikey` on quote requests; Merge Swap POST sends it in the body. It is not sent on status or Permit2 build. Keep private credentials on a backend and redact query strings. Do not assume a permanent authentication exemption or an unlimited quota. Do not cache signed execution artifacts as reusable quotes.

## Error handling

| Business code | Meaning | Application response |
| --- | --- | --- |
| `4000` | Invalid request | Correct parameters/roles |
| `4030` | Forbidden | Inspect access or rejection reason |
| `4040` | Token-risk rejection | Stop the swap and investigate the token |
| `5000` | Internal error | Bounded retry for a read; preserve request ID |
| `5010` | No usable route | Check pair, amount, filters, lifecycle, liquidity and indexing |
| `5030` | Service unavailable | Back off; refresh availability |
| `5040` | Unsupported API version (legacy code) | Check endpoint and deployment compatibility. Select V1 or V2 by path |

`ArcApiError.code` and `.status` are separate: local cancellation/timeout can use `408`, malformed/transport failures can use `0`, and `status` holds an HTTP status when available. SDK execution validation failure is a different stage; never disable it to work around an API error. A transaction with an uncertain submission status must be reconciled before another send.
