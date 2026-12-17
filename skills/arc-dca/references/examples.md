# DCA examples

See [the integration reference](integration.md) for deployment identity, funding and execution states. Save this file's code block as `arc-dca.ts` in a consumer using `viem@2.55.10`. These functions build requests and unsigned wallet inputs without calling the network. Run the repository's consumer check to execute the examples with synthetic inputs and public read-only hash vectors.

```ts
// example: arc-dca.ts
import {
  encodeAbiParameters, encodeFunctionData, hashStruct, hashTypedData, hexToBytes, isAddress,
  maxUint160, maxUint256, maxUint48, parseAbi, parseAbiParameters, type Address, type Hex,
} from "viem";

function network(chainId: number) {
  if (chainId === 5042) return {
    base: "https://api.peach.ag/arc/intent-v2",
    manager: "0x92934ce743A0e4942Cc41A43727dd4b1BE78E445",
    handler: "0xB833F767908b9399ed35Fd4f6EafdCaFc88fcee4",
  } as const;
  if (chainId === 5042002) return {
    base: "https://api-arc.cipheron.org/intent-v2",
    manager: "0xb245C411dA5B0fb63a7f23012c8c20cBaa8B289A",
    handler: "0xeFEBF0E10df371B435930B2cb8218456B9522c5a",
  } as const;
  throw new Error("Choose Arc Mainnet or Arc Testnet");
}

const managerAbi = parseAbi([
  "struct Plan { address owner; bytes32 salt; address sellToken; address buyToken; address recipient; uint256 totalSellAmount; uint256 validFrom; uint256 expiry; address handler; bytes staticInput; uint16 maxSlippageBps; }",
  "function cancelPlan(Plan plan)",
]);
const planTypes = { Plan: managerAbi[0].inputs[0].components } as const;
const recurringParams = parseAbiParameters(
  "uint256 numTranches, uint256 interval, uint256 startTime, uint8 trancheSizing, uint256 staticLimitPerUnit, uint8 missedPolicy, uint256 trancheTtl",
);
const unit = 10n ** 18n;
const bytes32 = /^0x[0-9a-fA-F]{64}$/;
const shortId = /^D-[0-9A-HJKMNP-TV-Z]{12}$/i;

function address(value: string): Address {
  if (typeof value !== "string" || !isAddress(value) || /^0x(?:0{40}|e{40})$/i.test(value)) {
    throw new Error("Expected a nonzero Arc ERC-20 or account address");
  }
  return value;
}

function raw(value: string, maximum = maxUint256): bigint {
  if (typeof value !== "string" || !/^\d{1,78}$/.test(value)) throw new Error("Expected integer base units");
  const amount = BigInt(value);
  if (amount === 0n || amount > maximum) throw new Error("Raw amount is outside bounds");
  return amount;
}

type DcaInput = {
  owner: string; sellToken: string; buyToken: string; recipient: string;
  totalSellAmount: string; minBuyAmountPerOrder: string; salt: Hex;
  orderCount: number; intervalSeconds: number; startTime: number; expiry: number; maxSlippageBps: number;
};

export function prepareDca(chainId: number, input: DcaInput, now = Math.floor(Date.now() / 1000)) {
  const { base, manager, handler } = network(chainId);
  const { orderCount, intervalSeconds, startTime, expiry, maxSlippageBps, salt } = input;
  if (!Number.isInteger(orderCount) || orderCount < 1 || orderCount > 256) throw new Error("Invalid order count");
  if (!Number.isSafeInteger(intervalSeconds) || intervalSeconds <= 0) throw new Error("Invalid interval seconds");
  if (![now, startTime, expiry].every(value => Number.isSafeInteger(value) && value >= 0) ||
      startTime < now || expiry <= startTime || BigInt(expiry) > maxUint48) {
    throw new Error("Invalid or expired time range");
  }
  const lastDue = BigInt(startTime) + BigInt(orderCount - 1) * BigInt(intervalSeconds);
  if (lastDue >= BigInt(expiry)) throw new Error("Schedule outlives plan");
  if (!Number.isInteger(maxSlippageBps) || maxSlippageBps < 0 || maxSlippageBps >= 10000) {
    throw new Error("Invalid slippage bps");
  }
  if (typeof salt !== "string" || !bytes32.test(salt)) throw new Error("Expected a bytes32 salt");
  const owner = address(input.owner), recipient = address(input.recipient);
  const sellToken = address(input.sellToken), buyToken = address(input.buyToken);
  if (sellToken.toLowerCase() === buyToken.toLowerCase()) throw new Error("Choose different tokens");
  const totalSellAmount = raw(input.totalSellAmount, maxUint160);
  const count = BigInt(orderCount);
  if (totalSellAmount % count !== 0n) throw new Error("Total must divide into whole raw units per order");
  const perSell = totalSellAmount / count;
  const perMinBuy = raw(input.minBuyAmountPerOrder);
  const floorPerUnit = (perMinBuy * unit + perSell - 1n) / perSell;
  const effectiveMinBuy = (floorPerUnit * perSell + unit - 1n) / unit;
  if (floorPerUnit > maxUint256 || effectiveMinBuy > maxUint256) throw new Error("DCA floor overflow");
  const staticInput = encodeAbiParameters(recurringParams,
    [count, BigInt(intervalSeconds), BigInt(startTime), 0, floorPerUnit, 0, 0n]);
  const message = {
    owner, salt, sellToken, buyToken, recipient, totalSellAmount, validFrom: BigInt(startTime),
    expiry: BigInt(expiry), handler, staticInput, maxSlippageBps,
  };
  const typedData = {
    domain: { name: "PeachConditionalOrderManager", version: "1", chainId, verifyingContract: manager },
    types: planTypes, primaryType: "Plan", message,
  } as const;
  return {
    typedData, signingDigest: hashTypedData(typedData),
    planId: hashStruct({ data: message, types: planTypes, primaryType: "Plan" }),
    lastDue, effectiveMinBuy,
    request: { method: "POST", url: `${base}/dca`, body: {
      owner, sell_token: sellToken, buy_token: buyToken, recipient,
      sell_amount_per_order: perSell.toString(), min_buy_amount_per_order: perMinBuy.toString(),
      order_count: orderCount, interval_seconds: intervalSeconds, start_time: startTime, expiry,
      salt, max_slippage_bps: maxSlippageBps,
    } },
  } as const;
}

export function dcaOrdersUrl(chainId: number, owner: string, type: "open" | "history" = "open") {
  if (type !== "open" && type !== "history") throw new Error("Invalid list type");
  return `${network(chainId).base}/dca?${new URLSearchParams({ owner: address(owner), type })}`;
}

function planId(value: string) {
  if (typeof value !== "string" || !bytes32.test(value)) throw new Error("Expected an original bytes32 plan ID");
  return value.toLowerCase();
}

export function dcaDetailUrl(chainId: number, id: string) {
  const encoded = typeof id === "string" && shortId.test(id) ? encodeURIComponent(id) : planId(id);
  return `${network(chainId).base}/dca/${encoded}`;
}

export function dcaExecutionsUrl(chainId: number, id: string) {
  return `${dcaDetailUrl(chainId, planId(id))}/executions`;
}

export function dcaActivity(chainId: number, ids: string[]) {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 100) throw new Error("Expected 1 to 100 plan IDs");
  return { method: "POST", url: `${network(chainId).base}/dca/activity/batch`, body: { plan_ids: Array.from(ids, planId) } } as const;
}

export function prepareDcaCancellation(
  chainId: number, walletOwner: string, order: { owner: string; plan_id: Hex },
  original?: ReturnType<typeof prepareDca>["typedData"]["message"],
) {
  const account = address(walletOwner);
  if (account.toLowerCase() !== address(order.owner).toLowerCase()) throw new Error("Wallet is not the plan owner");
  const { manager } = network(chainId);
  const id = planId(order.plan_id);
  if (original && (account.toLowerCase() !== original.owner.toLowerCase() ||
      hashStruct({ data: original, types: planTypes, primaryType: "Plan" }) !== id)) {
    throw new Error("Original Plan does not match plan ID and owner");
  }
  return {
    api: { account, message: { raw: hexToBytes(order.plan_id) }, method: "DELETE", url: dcaDetailUrl(chainId, id) },
    transaction: original && {
      account, chainId, to: manager, value: 0n,
      data: encodeFunctionData({ abi: managerAbi, functionName: "cancelPlan", args: [original] }),
    },
  } as const;
}
```

The creation draft contains the unsigned POST JSON and the matching typed data. The application obtains the 65-byte owner signature only after wallet confirmation and adds it as `signature`. For cancellation, sign the raw `api.message` with EIP-191. Its DELETE JSON has just `signature`.

For an unsigned on-chain cancellation, pass the original Plan message. To reconstruct an existing Plan from `detail.plan.raw_plan`, map `owner`, `salt`, `sell_token`, `buy_token`, `recipient`, `total_sell_amount`, `valid_from`, `expiry`, `handler`, `static_input` and `max_slippage_bps` to the corresponding typed fields. Parse the `uint256` fields as `bigint`. Use the original `handler` and `static_input`, including for older plans. Verify the detail comes from the selected chain and the hard-cancel target is the matching Manager. The Plan ID is a struct hash and carries no chain ID by itself.
