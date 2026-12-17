import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = ["README.md", "CHANGELOG.md", "tests/scenarios.md", ...readdirSync(join(root, "skills"), { recursive: true })
  .filter(name => name.endsWith(".md")).map(name => join("skills", name))];
const examples = new Map();
let links = 0;
for (const file of files) {
  const text = readFileSync(join(root, file), "utf8");
  assert(!/\p{Script=Han}/u.test(text), `${file}: documentation must be English`);
  if (file.endsWith("SKILL.md")) {
    // This repository uses single-line name/description fields, not a general YAML parser.
    const frontmatter = text.match(/^---\n([\s\S]*?)\n---\n/);
    assert(frontmatter, `${file}: missing frontmatter`);
    const name = frontmatter[1].match(/^name: ([a-z0-9-]+)$/m)?.[1];
    assert.equal(name, file.split(/[\\/]/).at(-2), `${file}: name must match directory`);
    assert.match(frontmatter[1], /^description: .+$/m, `${file}: missing description`);
  }
  for (const match of text.matchAll(/```ts\n\/\/ example: ([a-z0-9-]+\.ts)\n([\s\S]*?)\n```/g)) {
    assert(!examples.has(match[1]), `Duplicate example: ${match[1]}`);
    examples.set(match[1], match[2]);
  }
  assert.equal((text.match(/```ts\n/g) ?? []).length,
    [...text.matchAll(/```ts\n\/\/ example:/g)].length, `${file}: unlabelled TypeScript example`);
  for (const [, target] of text.replace(/```[\s\S]*?```/g, "").matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    if (/^https:\/\//.test(target)) { new URL(target); continue; }
    const path = target.split("#")[0];
    if (path) assert(existsSync(resolve(root, dirname(file), path)), `${file}: broken link ${target}`);
    links++;
  }
}
assert.deepEqual(files.filter(file => file.endsWith("SKILL.md")).map(file => file.split(/[\\/]/).at(-2)).sort(),
  ["arc-aggregator", "arc-dca", "arc-launchpad", "arc-limit-order"]);
assert.equal(examples.size, 7);
console.log(`Structure OK: 4 English skills, ${links} local links, ${examples.size} complete TypeScript examples`);

const args = process.argv.slice(2);
if (args.length === 0) process.exit(0);
assert(args.length === 2 && args[0] === "--consumer", "Usage: node tests/check.mjs [--consumer TEMP_DIRECTORY]");
const consumer = resolve(args[1]);
assert(consumer !== resolve(root) && !consumer.startsWith(root), "Use a temporary consumer outside the repository");
const modules = join(consumer, "node_modules");
for (const [name, version] of Object.entries({
  "@masterpeach/arc-aggregator-sdk": "1.4.0",
  "@masterpeach/launchpad-sdk": "1.0.1",
  viem: "2.55.10", typescript: "5.9.2",
})) {
  assert.equal(JSON.parse(readFileSync(join(modules, name, "package.json"), "utf8")).version, version);
}
const output = join(consumer, "peach-ai-skills-examples");
mkdirSync(output, { recursive: true });
writeFileSync(join(output, "package.json"), JSON.stringify({ type: "module" }));
for (const [name, source] of examples) writeFileSync(join(output, name), source);
writeFileSync(join(output, "tsconfig.json"), JSON.stringify({
  compilerOptions: { target: "ES2022", module: "NodeNext", moduleResolution: "NodeNext",
    strict: true, skipLibCheck: true, outDir: "compiled" }, include: [...examples.keys()],
}));
execFileSync(process.execPath, [join(modules, "typescript/bin/tsc"), "-p", join(output, "tsconfig.json")], { stdio: "inherit" });
const load = name => import(pathToFileURL(join(output, "compiled", name)).href);
const { assertMainnetStatus, API_BASE_URL, EXECUTION_ROUTER, LEGACY_EXECUTION_ROUTER } = await load("aggregator-setup.js");
const { previewMainnetSwap } = await load("aggregator-quote.js");
const { minimumFromQuote, requireConfirmedMinimum } = await load("aggregator-minimum.js");
const { deployments, connectLaunchpad } = await load("launchpad-setup.js");
const { readLaunchTerms } = await load("launchpad-terms.js");
await assert.rejects(connectLaunchpad("unsupported", {}), /Choose Arc Testnet or Mainnet/);
await assert.rejects(readLaunchTerms({ getLaunchGate: async (_creator, options) => {
  assert.equal(options.blockNumber, 77n);
  return { canLaunch: false };
} }, { getBlockNumber: async () => 77n }, "0x1111111111111111111111111111111111111111", {}), /creator cannot launch/);

const status = { providers: ["UNISWAPV4"], chainflows: [], arc_router: {
  chain_id: 5042, execution_router_address: EXECUTION_ROUTER,
  max_custom_fee_bps: 100, max_protocol_cut_bps: 10000,
} };
assertMainnetStatus(status);
for (const overrides of [{ chain_id: 5042002 }, { chain_id: undefined }, { execution_router_address: LEGACY_EXECUTION_ROUTER },
  { execution_router_address: "0x1111111111111111111111111111111111111111" }]) {
  assert.throws(() => assertMainnetStatus({ ...status, arc_router: { ...status.arc_router, ...overrides } }));
}
for (const minimum of [99n, 100n, 101n]) {
  for (const result of [{ tx: { amountOutMin: minimum } }, { raw: { amount_out_min: String(minimum) } }]) {
    if (minimum < 100n) assert.throws(() => requireConfirmedMinimum(result, 100n));
    else requireConfirmedMinimum(result, 100n);
  }
}
for (const invalid of [0n, -1n]) {
  assert.throws(() => requireConfirmedMinimum({ tx: { amountOutMin: 100n } }, invalid));
  assert.throws(() => minimumFromQuote(invalid, 0, 50));
}
assert.equal(minimumFromQuote(1003n, 333, 50), 965n);
assert.equal(minimumFromQuote(9007199254740993n, 0, 0), 9007199254740993n);
assert.throws(() => minimumFromQuote(1n, 0, 50), /rounds to zero/);
for (const bps of [-1, 0.5, NaN, Infinity, 10000]) {
  assert.throws(() => minimumFromQuote(100000n, 0, bps));
  assert.throws(() => minimumFromQuote(100000n, bps, 50));
}
const confirmedMinimum = minimumFromQuote(100000n, 0, 50);
const refreshedMinimum = minimumFromQuote(95000n, 0, 50);
assert.equal(confirmedMinimum, 99500n);
assert.equal(refreshedMinimum, 94525n);
// Direct preparation and delegated build both use tx; delegated prepare uses raw.
for (const result of [
  { tx: { amountOutMin: refreshedMinimum } },
  { raw: { amount_out_min: String(refreshedMinimum) } },
]) {
  assert.throws(() => requireConfirmedMinimum(result, confirmedMinimum), /confirm the new minimum/);
}
assert.throws(() => requireConfirmedMinimum(
  { tx: { amountOutMin: 9007199254740992n } }, 9007199254740993n,
));

const originalFetch = globalThis.fetch;
const requests = [];
const from = "0x3600000000000000000000000000000000000000";
const target = "0x1111111111111111111111111111111111111111";
let responseRouter = LEGACY_EXECUTION_ROUTER;
let quoteCode = 200;
let poolId = `0x${"ab".repeat(32)}`;
globalThis.fetch = async input => {
  const url = new URL(String(input));
  assert.equal(url.origin + "/arc", API_BASE_URL);
  assert.equal(url.searchParams.get("chain_id"), "5042");
  requests.push(url);
  const isStatus = url.pathname === "/arc/router/status";
  assert(isStatus || url.pathname === "/arc/router/find_routes", "Preview tried an execution endpoint");
  return new Response(JSON.stringify({ code: isStatus ? 200 : quoteCode, msg: "fixture", data: isStatus ? status : {
    request_id: "offline-fixture", quote_ts: 1, amount_in: url.searchParams.get("amount"), amount_out: "123",
    deviation_ratio: "", paths: [{
      pool: poolId, provider: "UNISWAPV4", adapter: target, token_in: from, token_out: target,
      direction: true, fee_rate: "0.003", amount_in: url.searchParams.get("amount"), amount_out: "123",
    }], contracts: { execution_router: responseRouter },
  } }), { headers: { "content-type": "application/json" } });
};
try {
  await assert.rejects(previewMainnetSwap(from, from, 1n));
  await assert.rejects(previewMainnetSwap(from, target, 0n));
  await assert.rejects(previewMainnetSwap("bad-address", target, 1n));
  await assert.rejects(previewMainnetSwap("0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE", target, 1n));
  assert.equal(requests.length, 0);
  const quote = await previewMainnetSwap(from, target, 9007199254740993n);
  assert.equal(quote.amount_in, "9007199254740993");
  assert.equal(quote.paths[0].pool, poolId, "V4 preview must preserve its bytes32 poolId");
  assert.equal(requests.at(-1).searchParams.get("by_amount_in"), "true");
  // Compatibility emitted by the pinned SDK, not a caller-supplied requirement.
  assert.equal(requests.at(-1).searchParams.get("v"), "1001500");
  poolId = `0x${"ab".repeat(31)}`;
  await assert.rejects(previewMainnetSwap(from, target, 1n));
  poolId = `0x${"ab".repeat(32)}`;
  for (const wrongRouter of [target, EXECUTION_ROUTER]) {
    responseRouter = wrongRouter;
    await assert.rejects(previewMainnetSwap(from, target, 1n), /unexpected Execution Router/);
  }
  responseRouter = LEGACY_EXECUTION_ROUTER;
  quoteCode = 5010;
  await assert.rejects(previewMainnetSwap(from, target, 1n), error => error.code === 5010);
} finally {
  globalThis.fetch = originalFetch;
}

// Inspect the published client's request routing without obtaining execution artifacts.
const { ApiClient } = await import(pathToFileURL(join(modules, "@masterpeach/arc-aggregator-sdk/dist/index.js")).href);
let executionRequest;
const api = new ApiClient({ baseUrl: API_BASE_URL, chainId: 5042, apiKey: "fixture-key", fetch: async (input, init) => {
  const url = new URL(String(input));
  assert.equal(url.searchParams.get("chain_id"), "5042");
  assert.equal(executionRequest, undefined, "Expected only one HTTP request");
  executionRequest = { url, init };
  return new Response(JSON.stringify({ code: 5010, msg: "offline fixture" }), {
    headers: { "content-type": "application/json" },
  });
} });
const direct = { from, target, amount: 1000n, executor: target };
const delegated = { ...direct, payer: from, recipient: target };
const build = { quoteId: `0x${"ab".repeat(32)}`, payerSignature: `0x${"cd".repeat(65)}` };
const merge = { froms: [{ coinType: from, amount: 1000n }], target, executor: target };
const mergeInputs = [{ coin_type: from, amount: "1000" }];
for (const [request, path] of [
  [() => api.swap(direct), "/arc/router/swap"],
  [() => api.swapAllowance(direct), "/arc/router/swap/allowance"],
  [() => api.allowanceSwap(direct), "/arc/router/allowance/swap"],
  [() => api.swapPermit2(delegated), "/arc/router/swap/permit2"],
  [() => api.permit2Swap(delegated), "/arc/router/permit2/swap"],
]) {
  const { url } = await checkRequest(request, path, "GET");
  assert.equal(url.searchParams.get("v"), "1001500");
}
const partial = await checkRequest(() => api.allowanceSwap({ ...direct, partialFill: true }), "/arc/router/allowance/swap", "GET");
assert.equal(partial.url.searchParams.get("partial_fill"), "true");

const permit2Build = await checkRequest(() => api.swapPermit2Build(build), "/arc/router/swap/permit2/build", "POST");
assert.deepEqual([...permit2Build.url.searchParams], [["chain_id", "5042"]]);
assert.deepEqual(JSON.parse(permit2Build.init.body), { quote_id: build.quoteId, payer_signature: build.payerSignature });

const mergePath = "/arc/router/allowance/merge_swap";
const mergeGet = await checkRequest(() => api.getMergeSwapAllowance(merge), mergePath, "GET");
assert.deepEqual(JSON.parse(mergeGet.url.searchParams.get("froms")), mergeInputs);
const mergePost = await checkRequest(() => api.getMergeSwapAllowance(merge, "POST"), mergePath, "POST");
assert.deepEqual([...mergePost.url.searchParams], [["chain_id", "5042"]]);
const mergeBody = JSON.parse(mergePost.init.body);
assert.deepEqual(mergeBody.froms, mergeInputs);
assert.equal(mergeBody.apikey, "fixture-key");
assert(!Object.hasOwn(mergeBody, "chain_id"));
assert(!Object.hasOwn(mergeBody, "v"));

async function checkRequest(request, path, method) {
  executionRequest = undefined;
  await assert.rejects(request, error => error.code === 5010);
  assert(executionRequest);
  assert.equal(executionRequest.url.pathname, path);
  assert.equal(executionRequest.init?.method ?? "GET", method);
  return executionRequest;
}

const launchpad = await import(pathToFileURL(join(modules, "@masterpeach/launchpad-sdk/dist/index.js")).href);
const addressDoc = readFileSync(join(root, "skills/arc-launchpad/references/networks-and-contracts.md"), "utf8");
const contractFields = { LaunchFactory: "factory", "Current LaunchForwarder": "launchForwarder",
  FeeEscrow: "feeEscrow", PartnerRegistry: "partnerRegistry", BuybackVault: "buybackVault",
  GraduationCoordinator: "graduationCoordinator", MemeHook: "memeHook",
  HolderDistributorFactory: "holderDistributorFactory", "V4 PoolManager": "v4PoolManager", "Launchpad V4 Permit2": "permit2" };
for (const line of addressDoc.split("\n")) {
  const [label, testnet, mainnet] = line.split("|").slice(1, 4).map(value => value.trim().replaceAll("`", ""));
  if (!Object.hasOwn(contractFields, label)) continue;
  assert.equal(testnet, deployments.testnet.contracts[contractFields[label]]);
  assert.equal(mainnet, deployments.mainnet.contracts[contractFields[label]]);
}
for (const [network, chainId] of [["testnet", 5042002], ["mainnet", 5042]]) {
  const deployment = deployments[network];
  assert.equal(deployment.chainId, chainId);
  assert.equal(launchpad.launchpadCreationSpender(deployment, "createToken"), deployment.contracts.factory);
  assert.equal(launchpad.launchpadCreationSpender(deployment, "launchAndBuy"), deployment.contracts.launchForwarder);
  assert.notEqual(deployment.contracts.launchForwarder, deployment.contracts.legacyLaunchForwarder);
  assert(deployment.contracts.holderDistributorFactory);
}
assert.equal(deployments.mainnet.economics.quoteTokens.length, 1);
assert.equal(deployments.mainnet.economics.quoteTokens[0].address, from);
assert.equal(deployments.mainnet.economics.quoteTokens[0].decimals, 6);
assert.equal(launchpad.launchpadGraduateIsIdempotentSuccess("notGraduated"), false);
assert.equal(launchpad.launchpadGraduateIsIdempotentSuccess("swept"), true);
assert.equal(launchpad.MAX_SLIPPAGE_BPS, 5000);
assert.equal(launchpad.assertSlippage({ bps: 0 }), 0);
assert.equal(launchpad.assertSlippage({ bps: 2000 }), 2000); // SDK acceptance does not grant application approval.
assert.equal(launchpad.assertSlippage({ bps: 5000 }), 5000);
for (const bps of [-1, 0.5, NaN, Infinity, 5001, 10000]) {
  assert.throws(() => launchpad.applySlippageToMinimumOut(1000n, { bps }), launchpad.InvalidSlippageError);
}
for (const quote of [-1n, 0n]) {
  assert.throws(() => launchpad.applySlippageToMinimumOut(quote, { bps: 50 }), launchpad.InvalidSlippageError);
}
assert.equal(launchpad.applySlippageToMinimumOut(1n, { bps: 50 }), 1n);
const submittedMinimum = launchpad.applySlippageToMinimumOut(1000n, { bps: 50 });
assert.equal(submittedMinimum, 995n);
assert.equal(launchpad.mulDivUp(submittedMinimum, 60n, 100n), 597n);
assert.equal(launchpad.mulDivUp(submittedMinimum, 59n, 100n), 588n);
assert(launchpad.mulDivUp(submittedMinimum, 59n, 100n) < 597n, "A lower partial fill must not retain the old displayed bound");
console.log("Typecheck and offline checks OK: Mainnet requests, V4 pool IDs, exact amounts, fee rounding, slippage bounds, confirmed minima, deployments, spenders and closing-buy scaling");

const limitOrder = await load("arc-limit-order.js");
const dca = await load("arc-dca.js");
const { decodeAbiParameters, decodeFunctionData, parseAbi, parseAbiParameters, toHex, maxUint160, maxUint256 } =
  await import(pathToFileURL(join(modules, "viem/_esm/index.js")).href);
const orderOwner = "0x1111111111111111111111111111111111111111";
const orderPair = {
  owner: orderOwner, recipient: orderOwner,
  sellToken: "0x2222222222222222222222222222222222222222",
  buyToken: "0x3333333333333333333333333333333333333333",
  salt: `0x${"ab".repeat(32)}`, expiry: 2000100000, maxSlippageBps: 50,
};
const start = 2000000000;
const limitId = "11111111-1111-4111-8111-111111111111";
const limitInput = { ...orderPair, sellAmount: "1000000", minBuyAmount: "900001", nonce: "7", validFrom: start };
const dcaInput = {
  ...orderPair, totalSellAmount: "2000000", minBuyAmountPerOrder: "900001",
  orderCount: 2, intervalSeconds: 3600, startTime: start,
};
// Read-only hashIntent, hashPlan and planDigest at the blocks recorded in the references.
for (const [chain, base, settlement, manager, limitHash, expectedPlanId, planDigest] of [
  [5042, "https://api.peach.ag/arc/intent-v2", "0x3891323c03f55BB4067aC0908817F14E981E81d5",
    "0x92934ce743A0e4942Cc41A43727dd4b1BE78E445",
    "0x3cc7d7c4bebcceededd14b2baf063ce67a3968eeae354b68def39a1b6eb31021",
    "0xdd4f614c943cfb709cd575114f40cf0f23a6c0a1e4af9d3fd6edcbb6ab0a0755",
    "0xc28c48bc39d6de1949a60fd849add3523601115e5ef2e977dfa9c3309e2dc562"],
  [5042002, "https://api-arc.cipheron.org/intent-v2", "0x32EB3cEab6D50531992c671D9D8eE8e4Fd499bca",
    "0xb245C411dA5B0fb63a7f23012c8c20cBaa8B289A",
    "0x2ac5c7a40fc0b56b613d1742db6dd29d3e2893e77624262b888ed23eb986a21d",
    "0xee4488c7a1be7efadb767d835d4ad02ac832748cd97518779211c572990be30e",
    "0x33097d4caddb3211ae8f084d27108a019d3c86dc7369f2ead33f11d7c5316d27"],
]) {
  const limit = limitOrder.prepareLimit(chain, limitInput, start);
  assert.equal(limit.intentHash, limitHash);
  assert.equal(limit.typedData.domain.verifyingContract, settlement);
  assert.deepEqual(limit.request, { method: "POST", url: `${base}/limit`, body: {
    owner: orderOwner, sell_token: orderPair.sellToken, buy_token: orderPair.buyToken, recipient: orderOwner,
    sell_amount: "1000000", min_buy_amount: "900001", nonce: "7", salt: orderPair.salt,
    valid_from: start, expiry: orderPair.expiry, max_slippage_bps: 50,
  } });
  assert.equal(limitOrder.limitOrdersUrl(chain, orderOwner, "history"), `${base}/limit?owner=${orderOwner}&type=history`);
  assert.equal(limitOrder.limitDetailUrl(chain, "L-000000000000"), `${base}/limit/L-000000000000`);
  assert.deepEqual(limitOrder.limitActivity(chain, [limitId]), {
    method: "POST", url: `${base}/limit/activity/batch`, body: { intent_ids: [limitId] },
  });
  const limitDetail = { owner: orderOwner, intent_id: limitId, intent_hash: limitHash };
  const cancel = limitOrder.prepareLimitCancellation(chain, orderOwner, limitDetail, limit.typedData.message);
  assert.equal(cancel.api.method, "DELETE");
  assert.equal(cancel.api.url, `${base}/limit/${limitId}`);
  assert.equal(toHex(cancel.api.message.raw), limitHash);
  assert.equal(cancel.transaction.to, settlement);
  assert.equal(cancel.transaction.chainId, chain);
  assert.equal(cancel.transaction.value, 0n);
  assert.deepEqual(decodeFunctionData({ abi: parseAbi(["function cancelNonce(uint256)"]),
    data: cancel.transaction.data }), { functionName: "cancelNonce", args: [7n] });
  assert.throws(() => limitOrder.prepareLimitCancellation(chain, orderOwner, limitDetail,
    { ...limit.typedData.message, nonce: 8n }), /does not match/);
  assert.throws(() => limitOrder.prepareLimitCancellation(chain, orderPair.buyToken, limitDetail), /owner/);

  const plan = dca.prepareDca(chain, dcaInput, start);
  assert.equal(plan.planId, expectedPlanId);
  assert.equal(plan.signingDigest, planDigest);
  assert.equal(plan.typedData.domain.verifyingContract, manager);
  assert.deepEqual(plan.request, { method: "POST", url: `${base}/dca`, body: {
    owner: orderOwner, sell_token: orderPair.sellToken, buy_token: orderPair.buyToken, recipient: orderOwner,
    sell_amount_per_order: "1000000", min_buy_amount_per_order: "900001", order_count: 2,
    interval_seconds: 3600, start_time: start, expiry: orderPair.expiry, salt: orderPair.salt, max_slippage_bps: 50,
  } });
  assert.equal(plan.typedData.message.totalSellAmount, 2000000n);
  assert.equal(plan.lastDue, 2000003600n);
  assert.equal(plan.effectiveMinBuy, 900001n);
  assert.deepEqual(decodeAbiParameters(parseAbiParameters("uint256,uint256,uint256,uint8,uint256,uint8,uint256"),
    plan.typedData.message.staticInput), [2n, 3600n, BigInt(start), 0, 900001000000000000n, 0, 0n]);
  assert.equal(dca.dcaOrdersUrl(chain, orderOwner), `${base}/dca?owner=${orderOwner}&type=open`);
  assert.equal(dca.dcaDetailUrl(chain, "D-000000000000"), `${base}/dca/D-000000000000`);
  assert.equal(dca.dcaExecutionsUrl(chain, plan.planId), `${base}/dca/${plan.planId}/executions`);
  assert.deepEqual(dca.dcaActivity(chain, [plan.planId]), {
    method: "POST", url: `${base}/dca/activity/batch`, body: { plan_ids: [plan.planId] },
  });
  const dcaDetail = { owner: orderOwner, plan_id: plan.planId };
  const stop = dca.prepareDcaCancellation(chain, orderOwner, dcaDetail, plan.typedData.message);
  assert.equal(stop.api.method, "DELETE");
  assert.equal(stop.api.url, `${base}/dca/${plan.planId}`);
  assert.equal(toHex(stop.api.message.raw), plan.planId);
  assert.equal(stop.transaction.to, manager);
  assert.equal(stop.transaction.chainId, chain);
  assert.equal(stop.transaction.value, 0n);
  assert.deepEqual(decodeFunctionData({ abi: parseAbi([
    "struct Plan { address owner; bytes32 salt; address sellToken; address buyToken; address recipient; uint256 totalSellAmount; uint256 validFrom; uint256 expiry; address handler; bytes staticInput; uint16 maxSlippageBps; }",
    "function cancelPlan(Plan plan)",
  ]), data: stop.transaction.data }), { functionName: "cancelPlan", args: [plan.typedData.message] });
  assert.throws(() => dca.prepareDcaCancellation(chain, orderOwner, dcaDetail,
    { ...plan.typedData.message, totalSellAmount: 1n }), /does not match/);
  assert.throws(() => dca.prepareDcaCancellation(chain, orderPair.buyToken, dcaDetail), /owner/);
}
assert.equal(limitOrder.minimumAtLimitPrice("buy", "100000000", "2", 8, 6), 5000000000n);
assert.equal(limitOrder.minimumAtLimitPrice("sell", "5000000000", "2", 8, 6), 100000000n);
assert.equal(limitOrder.minimumAtLimitPrice("buy", "1", "3", 6, 6), 1n);
assert.equal(limitOrder.minimumAtLimitPrice("sell", "3", "0.5", 6, 6), 2n);
assert.throws(() => limitOrder.minimumAtLimitPrice("buy", "10", "0", 6, 6), /positive/);
assert.throws(() => limitOrder.minimumAtLimitPrice("buy", "10", "1e-6", 6, 6), /decimal/);
for (const prepare of [
  (overrides, chain = 5042) => limitOrder.prepareLimit(chain, { ...limitInput, ...overrides }, start),
  (overrides, chain = 5042) => dca.prepareDca(chain, { ...dcaInput, ...overrides }, start),
]) {
  assert.throws(() => prepare({}, 56), /Choose Arc/);
  assert.throws(() => prepare({ expiry: start }), /time range/);
  assert.throws(() => prepare({ owner: "0x0" }), /address/);
  assert.throws(() => prepare({ sellToken: "0x" + "ee".repeat(20) }), /address/);
  assert.throws(() => prepare({ buyToken: orderPair.sellToken }), /different tokens/);
  assert.throws(() => prepare({ maxSlippageBps: 10000 }), /slippage/);
  assert.throws(() => prepare({ salt: "0xaa" }), /bytes32/);
}
assert.throws(() => limitOrder.prepareLimit(5042, { ...limitInput, sellAmount: "0.01" }, start), /base units/);
assert.throws(() => limitOrder.prepareLimit(5042, { ...limitInput, sellAmount: String(maxUint160 + 1n) }, start), /outside bounds/);
assert.throws(() => limitOrder.limitActivity(5042, ["L-000000000000"]), /original Limit/);
assert.throws(() => limitOrder.limitDetailUrl(5042, "../limit"), /Invalid Limit/);
for (const [overrides, message] of [
  [{ orderCount: 257 }, /order count/], [{ intervalSeconds: 0 }, /interval/],
  [{ expiry: start + 3600 }, /Schedule outlives/], [{ totalSellAmount: "2000001" }, /divide/],
  [{ minBuyAmountPerOrder: "0" }, /outside bounds/],
  [{ totalSellAmount: "2", minBuyAmountPerOrder: maxUint256.toString() }, /floor overflow/],
]) assert.throws(() => dca.prepareDca(5042, { ...dcaInput, ...overrides }, start), message);
assert.equal(dca.prepareDca(5042, { ...dcaInput, totalSellAmount: "6", minBuyAmountPerOrder: "1" }, start)
  .effectiveMinBuy, 2n);
assert.throws(() => dca.dcaActivity(5042, Array(101).fill("0x" + "ab".repeat(32))), /1 to 100/);
assert.throws(() => dca.dcaExecutionsUrl(5042, "D-000000000000"), /original bytes32/);
console.log("Arc order checks OK: limit price directions, two-chain hash vectors, request payloads, DCA schedules and unsigned cancellations");
