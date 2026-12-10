# Arc Mainnet HTTP API

Checked **2026-12-10** against `@masterpeach/arc-aggregator-sdk@1.4.0` and public docs. Only status and a read-only legacy preview were probed live. Exact-input ERC-20 swaps only; omit caller-supplied `v` (the SDK can add compatibility metadata).

Sources: [published SDK](https://www.npmjs.com/package/@masterpeach/arc-aggregator-sdk/v/1.4.0), [client configuration and errors](https://docs.peach.ag/documentation/arc/aggregator/core-features/api-configuration-cancellation-and-errors), [Direct Allowance](https://docs.peach.ag/documentation/arc/aggregator/core-features/direct-allowance), [Permit2 Witness](https://docs.peach.ag/documentation/arc/aggregator/core-features/delegated-execution-with-permit2-witness).

Use the [Arc HTTP reference](https://docs.peach.ag/api-reference/arc-aggregator). Keep `/arc` in the base URL and use the documented ERC-20 request behavior.

## Endpoints

Base URL: **`https://api.peach.ag/arc`**. The table documents the methods used by the verified SDK.

| Method and path | SDK method | Result |
| --- | --- | --- |
| `GET /router/status` | `ApiClient.getStatus()` | Providers, indexing state, router identity and fee policy |
| `GET /router/find_routes` | `findRoutes(...)` | Indicative quote; no transaction, plan or payer signature |
| `GET /router/swap` | `swap(...)` | Legacy Router V1 Direct Allowance |
| `GET /router/swap/allowance` | `swapAllowance(...)` | Router V2 Direct Allowance |
| `GET /router/allowance/swap` | `allowanceSwap(...)` | Alternate V2 Direct Allowance path |
| `GET /router/swap/permit2` | `swapPermit2(...)` | V2 Permit2 Witness preparation |
| `POST /router/swap/permit2/build` | `swapPermit2Build(...)` | Complete the frozen two-request Permit2 quote |
| `GET /router/permit2/swap` | `permit2Swap(...)` | V2 Permit2 with an empty-signature template; complete it locally with the SDK |
| `GET/POST /router/allowance/merge_swap` | `getMergeSwapAllowance(...)` | V2 ordered Direct Allowance batch; compatible `mergeSwapAllowance()` uses `/router/merge_swap/allowance` |

Do not use the removed `/router/swap/prepare` or `/router/swap/build` endpoints. `ArcClient` adds execution validation that the HTTP client does not provide. A ready transaction is not a submitted transaction.

## Request fields

Only exact-input is supported. Use `by_amount_in=true`; do not send `false` or expose an exact-output option just because a legacy SDK type accepts it. Omit `v` in direct HTTP integrations. In query strings, booleans and numbers are textual values. Amounts are decimal integer strings, never JSON floating-point values.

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
| `payer` | `payer` | Direct defaults to executor; delegated requires a different payer |
| `recipient` | `recipient` | Direct defaults to executor; delegated requires an explicit recipient |
| `slippage_bps` | `slippageBps` | Integer 0–9999; SDK default `50` means 0.5% |
| `deadline_secs` | `deadlineSecs` | Positive relative lifetime in seconds; SDK default `120` |
| `custom_fee_bps` | `customFeeBps` | Default `0`; bounded by active router policy; output fee |
| `custom_fee_receiver` | `customFeeReceiver` | Required for positive fee; nonzero, distinct from recipient and Router |
| `native_in`, `native_out` | `nativeIn`, `nativeOut` | Omit or `false`; Arc execution is ERC-20-only |

Execution-only fields do not apply to a plain preview. V2 supports optional bytes32 `partner_id` bound to the signed plan. Single-input V2 execution may opt into `partial_fill=true`; see [integration](integration.md) for its separate semantics from `allowPartialInput`. Do not invent arbitrary `hookData` fields.

The two-request Permit2 build accepts a bytes32 `quote_id` and the payer signature in its JSON body; it does not accept changed order terms:

```json
{
  "quote_id": "<fresh prepare quote_id>",
  "payer_signature": "<payer ECDSA signature for that prepared authorization>"
}
```

Those strings describe required inputs, not replayable artifacts. A preview `request_id` cannot be used as `quote_id`. Send signatures only in the build body, never in query parameters or logs. Expired artifacts require a new prepare and signature.

For a quote-only HTTP request, provide actual Mainnet token addresses and an integer amount in the environment:

```sh
curl --fail-with-body --get 'https://api.peach.ag/arc/router/find_routes' \
  --data-urlencode "from=${FROM_TOKEN:?Set the input ERC-20 address}" \
  --data-urlencode "target=${TO_TOKEN:?Set the output ERC-20 address}" \
  --data-urlencode "amount=${AMOUNT_RAW:?Set a positive integer input amount}" \
  --data-urlencode 'chain_id=5042' \
  --data-urlencode 'by_amount_in=true'
```

This shell command does not check business success; parse and validate the response as described below. It performs no approval, signature or execution.

## Response interpretation

- Require both an HTTP success and a JSON envelope with `code: 200`; success data is under `data`. Handle malformed/non-JSON responses separately.
- Status exposes `providers`, `chainflows`, and `arc_router`. Check `chain_id === 5042` and the pinned V2 Router, not just that `providers` is nonempty. Policy caps are live configuration.
- Quote exposes `request_id`, `quote_ts`, `amount_in`, `amount_out`, `paths` and the legacy V1 `contracts.execution_router`. A path includes provider, adapter, pool identifier, currencies, direction, fees, per-leg amounts and optional `extra_data`.
- Direct execution includes `quote_id`, `plan_hash`, roles, fees, signatures and `tx`. `tx` contains `to`, `data`, `value`, `entrypoint: "executePlan"` and `amount_out_min`.
- Two-request Permit2 preparation includes `quote_id`, `plan_hash`, roles, amounts, `amount_out_min` and `payer_authorization` (Permit2 owner/token/amount/nonce/deadline/Witness typed data). The single-request Permit2 response also carries an empty-signature template; it is not ready to submit.
- Build returns the transaction for that frozen artifact. SDK Direct/ready results expose `tx.amountOutMin` as `bigint`; a delegated prepared minimum is `BigInt(prepared.raw.amount_out_min)`.
- Amounts and nonces use arbitrary-precision integers. `quote_ts` and chainflow `update_at` are Unix milliseconds; plan and Witness deadlines are Unix seconds. `deadline_secs` is a duration, not an absolute timestamp.
- Preview paths use pool identifiers as addresses (V2/V3) or bytes32 (V4). Execution targets remain 20-byte addresses. Do not hand-build execution steps from previews.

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
| `5040` | Unsupported API version | Verify endpoint and deployment compatibility; `v` is not a required current integration setting |

`ArcApiError.code` and `.status` are separate: local cancellation/timeout can use `408`, malformed/transport failures can use `0`, and `status` holds an HTTP status when available. SDK execution validation failure is a different stage; never disable it to work around an API error. A transaction with an uncertain submission status must be reconciled before another send.
