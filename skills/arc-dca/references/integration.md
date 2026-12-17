# DCA integration

Checked **2026-12-17**. The [Peach Arc DCA page](https://www.peach.ag/arc/dca) uses `/intent-v2/dca` and EIP-712 `Plan` with domain name `PeachConditionalOrderManager`, version `1`. The Manager and RecurringOrderHandler determine what is due. Settlement V2 spends the sell token through Permit2.

## Networks and sources

| Network | RPC | API prefix | ConditionalOrderManager | RecurringOrderHandler | Settlement V2 |
| --- | --- | --- | --- | --- | --- |
| Arc Mainnet `5042` | `https://rpc.mainnet.arc.io` | `https://api.peach.ag/arc/intent-v2` | `0x92934ce743A0e4942Cc41A43727dd4b1BE78E445` | `0xB833F767908b9399ed35Fd4f6EafdCaFc88fcee4` | `0x3891323c03f55BB4067aC0908817F14E981E81d5` |
| Arc Testnet `5042002` | `https://rpc.testnet.arc.io` | `https://api-arc.cipheron.org/intent-v2` | `0xb245C411dA5B0fb63a7f23012c8c20cBaa8B289A` | `0xeFEBF0E10df371B435930B2cb8218456B9522c5a` | `0x32EB3cEab6D50531992c671D9D8eE8e4Fd499bca` |

Both use Permit2 `0x000000000022D473030F116dDEE9F6B43aC78BA3`. Select the network explicitly. The frontend chooses the API by base URL, with no `chain_id` query. Verify both tokens' ERC-20 addresses and `decimals()` on that chain. Arc USDC uses the six-decimal ERC-20 interface `0x3600000000000000000000000000000000000000`. Native 18-decimal gas USDC is a separate representation. The Arc API rejects a native token sentinel on either side.

- Frontend deployment `dpl_7bRfJmqbvJ3aqVKUpnGuEh9rerbj`. The network/API chunk SHA-256 is `dd58c8e7db68992f9121e0c5ae1e4447aa2d815bc95e7dc9e6cfb6d44ae65bb2`. [Network and HTTP chunk](https://www.peach.ag/_next/static/immutable/chunks/3z4nq1bvplcrt.js), [Plan encoder](https://www.peach.ag/_next/static/immutable/chunks/0vjydgihswol-.js), [wallet flow](https://www.peach.ag/_next/static/immutable/chunks/2wrh7z1_3hyww.js).
- Arc service reference `d41e533eda9546501db68b204f1ed00e2629f9cd`, `intent-api-v2` workspace package `0.1.0`. Use the Arc handler and contracts for exact constraints. The shared guide includes BSC examples. [DCA API handler](https://git.techpilots.org/arc/arc-intent-order/-/blob/d41e533eda9546501db68b204f1ed00e2629f9cd/crates/v2/api/src/handlers/dca_v2.rs), [RecurringOrderHandler](https://git.techpilots.org/arc/arc-intent-order/-/blob/d41e533eda9546501db68b204f1ed00e2629f9cd/contracts/src/v2/handlers/RecurringOrderHandler.sol), [Manager contract](https://git.techpilots.org/arc/arc-intent-order/-/blob/d41e533eda9546501db68b204f1ed00e2629f9cd/contracts/src/v2/ConditionalOrderManager.sol), [frontend interface guide](https://git.techpilots.org/arc/arc-intent-order/-/blob/d41e533eda9546501db68b204f1ed00e2629f9cd/docs/frontend-api-integration.md).
- No public DCA SDK was identified. The [published Arc Aggregator SDK 1.4.0](https://www.npmjs.com/package/@masterpeach/arc-aggregator-sdk/v/1.4.0) covers swaps. The [Peach Intent Order repository](https://git.techpilots.org/peach/peach-intent-order/-/tree/405a4040548341f7919abea42c3e58e1cf27c075) is the BSC lineage. Arc's separate deployments use the addresses above.
- Mainnet block `36826567` and Testnet block `77797133` confirmed chain IDs, contract bytecode, reciprocal Settlement/Manager bindings, Permit2, Manager handler allowlist, DCA domain separator, `hashPlan` and `planDigest` for synthetic fields. Public API reads returned empty plan lists, executions and activity, zero reservation for the synthetic owner and 404 for a missing short ID. The API's deployed image revision was unavailable. [Arc network guide](https://docs.arc-scan.io/docs/explorer).

## Prepare and fund

1. Convert the total spend and minimum buy received per tranche to raw units and send decimal integer strings. The API represents total sell as `sell_amount_per_order * order_count`. The example requires the confirmed total to divide exactly into whole raw units. If it does not divide, display the revised total and obtain fresh confirmation before preparing it. For example, 70 USDC across seven orders is `70000000` raw in total and `10000000` raw per order. Use real token decimals when converting the buy floor and round required output up.
2. `order_count` is 1–256. The interval is a positive whole number of **seconds**, e.g. 3600 for one hour or 86400 for one day. `start_time` and `expiry` are Unix seconds. Confirm those times and ensure the last due time `start_time + (order_count - 1) * interval_seconds` is strictly before expiry. For an immediate plan, use a fresh current or near-future start. Each tranche waits for its predecessor to fill. Overdue tranches may become eligible immediately after their predecessors. Eligibility is distinct from execution.
3. The Arc handler requires a positive `min_buy_amount_per_order`. Compute `staticLimitPerUnit = ceil(minBuyAmountPerOrder * 10^18 / sellAmountPerOrder)`. The handler rounds up again when converting that ratio to the actual tranche floor. Show the effective amount. The unsigned builder encodes `(count, interval, start, 0, staticLimitPerUnit, 0, 0)` with the deployed static ABI. The last field is a legacy TTL word. The Plan binds `staticInput`, owner, recipient, assets, total, validity, handler, salt and `maxSlippageBps`. `price_condition` is display metadata outside that signature, and the public create handler does not accept a zero floor even though the underlying contract can represent one. Use a fresh random salt and integer slippage from 0 through 9999, within the application's stricter policy.
4. Read `GET /tokens/required-amount?owner=…&token=…` on the selected Intent API. Per-product `GET /limit/tokens/available-balance` and `GET /dca/tokens/available-balance` return reservations. The DCA reservation covers unsubmitted pending tranches. Keep pending holds, in-flight commitments and raw RPC balance separate. Compare balance and both allowance layers against pending reservations across **both products** plus the entire new plan, with explicit treatment of in-flight amounts to avoid double-counting.
5. Check `ERC20.allowance(owner, Permit2)` and `Permit2.allowance(owner, sellToken, SettlementV2)`. Both must cover the required amount, and Permit2 expiration must reach plan expiry. The two approval calls in an application wallet are ERC-20 `approve(Permit2, amount)` and Permit2 `approve(sellToken, SettlementV2, amount, expiration)`. Verify spender and token before wallet confirmation, use a bounded amount and duration, and read back allowances. The Manager and Handler neither receive an ERC-20 approval nor act as the Permit2 spender. The compatibility field `permit2_sig` does not establish an allowance.
6. The [unsigned builder](examples.md) maps confirmed inputs to a Plan and `POST /dca` draft. An application wallet signs the EIP-712 Plan after explicit confirmation. The API accepts the Plan signature and rebuilds `staticInput` from the JSON fields. Create returns `201`, an original `plan_id` and `OFFCHAIN_ONLY`. The plan becomes on-chain through execution. Save its original message. The Plan ID is the EIP-712 struct hash. The signing digest also binds the selected chain and Manager.

## Read and reconcile

Paths below are relative to the network's Intent prefix.

| Read | Endpoint and key fields |
| --- | --- |
| Owner list | `GET /dca?owner=…&type=open` or `type=history`. Optional `limit` up to 200. Use `next_cursor.created_at` and `plan_id` together as `cursor_created_at` and `cursor_plan_id`. History's cursor timestamp represents update time. |
| Detail | `GET /dca/{id}` accepts a bytes32 Plan ID or public short `D-…` ID. `GET /orders/{order_id}` accepts the short ID. Read `plan`, `progress` and `executions`. |
| Executions | `GET /dca/{plan_id}/executions` uses the original Plan ID. Each item reports `tranche_index`, `due_at`, `status`, raw actual amounts and `tx_hash` where available. An empty executions response alone cannot establish plan existence. |
| Batch activity | Read-only `POST /dca/activity/batch` with JSON `{"plan_ids":["<bytes32>"]}`, up to 100. Use `activity_by_plan_id`. |

Plans may be `OFFCHAIN_ONLY`, `ACTIVE`, `SETTLING`, `COMPLETED`, `CANCELLED`, `EXPIRED` or `FAILED`. Preserve unknown statuses. Show actual execution separately from the next due time. For an on-chain result, match confirmed receipt and logs to the correct plan and tranche and reconcile actual filled amounts.

Safe public list example with a synthetic address:

```sh
curl --fail-with-body --get 'https://api.peach.ag/arc/intent-v2/dca' \
  --data-urlencode 'owner=0x1111111111111111111111111111111111111111' \
  --data-urlencode 'type=open' --data-urlencode 'limit=1'
```

## Cancel and handle errors

Fetch fresh detail and check the owner, status, selected network and original Plan ID. After explicit user confirmation, an application wallet can sign the raw 32 bytes of the Plan ID with EIP-191. API cancellation uses `DELETE /dca/{plan_id}` with JSON containing `signature` and returns `chain_cancel_recommended: true`. To invalidate the signed Plan on-chain, including before the first execution, the owner can separately confirm `ConditionalOrderManager.cancelPlan(originalPlan)`. Verify the original Plan against the Plan ID, check the receipt, `PlanCancelled` log and `getPlanState(planId).cancelled`, and re-read API executions as indexing catches up. Already submitted or included fills may race this change. Review remaining allowances and existing orders separately. Scheduling changes use cancellation and a newly confirmed replacement, since the service provides no pause, resume or schedule-edit routes.

Reject invalid interval, order count, amounts, expiry, `schedule_outlives_plan` and `dca_floor_overflow` before collecting a signature. Report an explicit funding, signature or policy error when returned. After a timeout or conflict, look up the original Plan ID and resolve its status before preparing a replacement. The examples verify unsigned construction. The public read-only checks used synthetic IDs and exercised no order creation, signing, cancellation or execution.
