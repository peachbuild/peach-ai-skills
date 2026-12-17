# Limit Order examples

See [the integration reference](integration.md) for deployment identity, funding and response handling. Save this file's code block as `arc-limit-order.ts` in a consumer using `viem@2.55.10`. The functions produce request descriptions or unsigned wallet inputs. They make no network calls. Run the repository's consumer check to execute the examples with synthetic inputs and public read-only hash vectors.

```ts
// example: arc-limit-order.ts
import {
  encodeFunctionData, hashTypedData, hexToBytes, isAddress, maxUint160, maxUint256, maxUint48,
  parseAbi, type Address, type Hex,
} from "viem";

function network(chainId: number) {
  if (chainId === 5042) return {
    base: "https://api.peach.ag/arc/intent-v2",
    settlement: "0x3891323c03f55BB4067aC0908817F14E981E81d5",
  } as const;
  if (chainId === 5042002) return {
    base: "https://api-arc.cipheron.org/intent-v2",
    settlement: "0x32EB3cEab6D50531992c671D9D8eE8e4Fd499bca",
  } as const;
  throw new Error("Choose Arc Mainnet or Arc Testnet");
}

const intentTypes = {
  Intent: [
    { name: "owner", type: "address" }, { name: "sellToken", type: "address" },
    { name: "buyToken", type: "address" }, { name: "recipient", type: "address" },
    { name: "sellAmount", type: "uint256" }, { name: "minBuyAmount", type: "uint256" },
    { name: "validFrom", type: "uint256" }, { name: "expiry", type: "uint256" },
    { name: "nonce", type: "uint256" }, { name: "salt", type: "bytes32" },
    { name: "maxSlippageBps", type: "uint16" },
  ],
} as const;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const shortId = /^L-[0-9A-HJKMNP-TV-Z]{12}$/i;
const bytes32 = /^0x[0-9a-fA-F]{64}$/;

function address(value: string): Address {
  if (typeof value !== "string" || !isAddress(value) || /^0x(?:0{40}|e{40})$/i.test(value)) {
    throw new Error("Expected a nonzero Arc ERC-20 or account address");
  }
  return value;
}

function raw(value: string, minimum = 1n, maximum = maxUint256): bigint {
  if (typeof value !== "string" || !/^\d{1,78}$/.test(value)) throw new Error("Expected integer base units");
  const amount = BigInt(value);
  if (amount < minimum || amount > maximum) throw new Error("Raw amount is outside bounds");
  return amount;
}

export function minimumAtLimitPrice(
  side: "buy" | "sell", soldRaw: string, quotePerBase: string, baseDecimals: number, quoteDecimals: number,
): bigint {
  if (side !== "buy" && side !== "sell") throw new Error("Choose buy or sell");
  if (![baseDecimals, quoteDecimals].every(value => Number.isInteger(value) && value >= 0 && value <= 255)) {
    throw new Error("Invalid token decimals");
  }
  if (typeof quotePerBase !== "string" || !/^\d{1,78}(?:\.\d{1,255})?$/.test(quotePerBase)) {
    throw new Error("Expected a decimal quote-per-base price");
  }
  const [whole, fraction = ""] = quotePerBase.split(".");
  const price = BigInt(whole + fraction);
  if (price === 0n) throw new Error("Limit price must be positive");
  const spend = raw(soldRaw, 1n, maxUint160);
  const base = 10n ** BigInt(baseDecimals + fraction.length);
  const quote = price * 10n ** BigInt(quoteDecimals);
  const [numerator, denominator] = side === "buy" ? [spend * base, quote] : [spend * quote, base];
  return raw(((numerator + denominator - 1n) / denominator).toString());
}

type LimitInput = {
  owner: string; sellToken: string; buyToken: string; recipient: string;
  sellAmount: string; minBuyAmount: string; nonce: string; salt: Hex;
  validFrom: number; expiry: number; maxSlippageBps: number;
};

type IntentMessage = {
  owner: Address; sellToken: Address; buyToken: Address; recipient: Address;
  sellAmount: bigint; minBuyAmount: bigint; validFrom: bigint; expiry: bigint;
  nonce: bigint; salt: Hex; maxSlippageBps: number;
};

function typedIntent(chainId: number, message: IntentMessage) {
  const { settlement } = network(chainId);
  return {
    domain: { name: "PeachIntentSettlementV2", version: "1", chainId, verifyingContract: settlement },
    types: intentTypes, primaryType: "Intent", message,
  } as const;
}

export function prepareLimit(chainId: number, input: LimitInput, now = Math.floor(Date.now() / 1000)) {
  const { base } = network(chainId);
  const { validFrom, expiry, maxSlippageBps, salt } = input;
  if (![now, validFrom, expiry].every(value => Number.isSafeInteger(value) && value >= 0) ||
      expiry <= now || expiry <= validFrom || BigInt(expiry) > maxUint48) throw new Error("Invalid or expired time range");
  if (!Number.isInteger(maxSlippageBps) || maxSlippageBps < 0 || maxSlippageBps >= 10000) {
    throw new Error("Invalid slippage bps");
  }
  if (typeof salt !== "string" || !bytes32.test(salt)) throw new Error("Expected a bytes32 salt");
  const owner = address(input.owner), recipient = address(input.recipient);
  const sellToken = address(input.sellToken), buyToken = address(input.buyToken);
  if (sellToken.toLowerCase() === buyToken.toLowerCase()) throw new Error("Choose different tokens");
  const sellAmount = raw(input.sellAmount, 1n, maxUint160);
  const minBuyAmount = raw(input.minBuyAmount), nonce = raw(input.nonce, 0n);
  const typedData = typedIntent(chainId, {
    owner, sellToken, buyToken, recipient, sellAmount, minBuyAmount,
    validFrom: BigInt(validFrom), expiry: BigInt(expiry), nonce, salt, maxSlippageBps,
  });
  return {
    typedData, intentHash: hashTypedData(typedData),
    request: { method: "POST", url: `${base}/limit`, body: {
      owner, sell_token: sellToken, buy_token: buyToken, recipient,
      sell_amount: sellAmount.toString(), min_buy_amount: minBuyAmount.toString(),
      valid_from: validFrom, expiry, nonce: nonce.toString(), salt, max_slippage_bps: maxSlippageBps,
    } },
  } as const;
}

export function limitOrdersUrl(chainId: number, owner: string, type: "open" | "history" = "open") {
  if (type !== "open" && type !== "history") throw new Error("Invalid list type");
  return `${network(chainId).base}/limit?${new URLSearchParams({ owner: address(owner), type })}`;
}

export function limitDetailUrl(chainId: number, id: string) {
  if (typeof id !== "string" || (!uuid.test(id) && !shortId.test(id))) throw new Error("Invalid Limit order ID");
  return `${network(chainId).base}/limit/${encodeURIComponent(id)}`;
}

export function limitActivity(chainId: number, intentIds: string[]) {
  if (!Array.isArray(intentIds) || intentIds.length < 1 || intentIds.length > 100 ||
      !Array.from(intentIds).every(id => typeof id === "string" && uuid.test(id))) {
    throw new Error("Expected 1 to 100 original Limit intent IDs");
  }
  return { method: "POST", url: `${network(chainId).base}/limit/activity/batch`,
    body: { intent_ids: intentIds.map(id => id.toLowerCase()) } } as const;
}

export function prepareLimitCancellation(
  chainId: number, walletOwner: string, order: { owner: string; intent_id: string; intent_hash: Hex },
  original?: IntentMessage,
) {
  const account = address(walletOwner);
  if (account.toLowerCase() !== address(order.owner).toLowerCase()) throw new Error("Wallet is not the order owner");
  if (typeof order.intent_id !== "string" || !uuid.test(order.intent_id) ||
      typeof order.intent_hash !== "string" || !bytes32.test(order.intent_hash)) throw new Error("Invalid Limit detail");
  const url = limitDetailUrl(chainId, order.intent_id.toLowerCase());
  if (original && (account.toLowerCase() !== original.owner.toLowerCase() ||
      hashTypedData(typedIntent(chainId, original)) !== order.intent_hash.toLowerCase())) {
    throw new Error("Original Intent does not match order hash and owner");
  }
  return {
    api: { account, message: { raw: hexToBytes(order.intent_hash) }, method: "DELETE", url },
    transaction: original && {
      account, chainId, to: network(chainId).settlement, value: 0n,
      data: encodeFunctionData({ abi: parseAbi(["function cancelNonce(uint256 nonce)"]),
        functionName: "cancelNonce", args: [original.nonce] }),
    },
  } as const;
}
```

The POST draft has the exact unsigned JSON fields. In a wallet integration the owner signs the matching `typedData`, and the application adds the 65-byte signature as `signature` only after the user confirms the reviewed fields. For API cancellation the wallet signs the raw `api.message` with EIP-191. Its DELETE JSON has just `signature`. The optional original Intent enables construction of the unsigned on-chain nonce cancellation. Use the preserved Intent message or map the original detail fields from snake case and recover integer fields as `bigint`. Recheck the target chain and require separate wallet confirmation for on-chain invalidation.
