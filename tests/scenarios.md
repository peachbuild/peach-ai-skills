# Behavioral acceptance cases

These developer review cases were checked against Aggregator SDK 1.4.0 and Launchpad SDK 1.0.1 on **2026-12-10**. Automated coverage includes structure, example typechecking, mock HTTP routing, minima and deployment-export consistency. These cases are not instructions to operate a wallet and do not certify live transaction execution.

| Request | Required behavior | Reject |
| --- | --- | --- |
| “Build a Mainnet USDC quote widget.” | `5042`, `/arc` API base, separate V1 preview and V2 status checks; quote works without a wallet or `weth`; integer amount with 6 USDC decimals; stale previews invalidated | Testnet defaults, 18-decimal ERC-20 USDC, execution during refresh |
| “My approval succeeded but swapping fails. I approved the adapter.” | Identify token/owner/flow/spender; V2 Direct approves the V2 Router proxy; delegated approves Permit2; creation and curve trades use their own targets | Approving implementation/adapters, treating approval `tx.to` as spender, widening slippage |
| “Use a sponsor to submit my user's swap.” | Distinct payer/executor and explicit recipient; exact Permit2 allowance before prepare; preserve minimum before signature and after build; simulate as executor; successful receipt | Same-account delegated mode, unsupported EIP-1271 promises, editing prepared terms, logging a signature |
| “Create a Classic token with an initial buy.” | Select Classic Mainnet explicitly, or use the legacy RC2 preset only for an existing Classic test; current Forwarder; Mainnet USDC only; gate and confirmed nonzero economics hash; correct allowance assets; refresh state after creation | Copying Testnet contracts/tUSDG into Mainnet, unchecked economics, treating predicted token as confirmed |
| “Buy succeeded, AutoGraduationFailed fired, and routing returns 5010.” | Preserve successful fill; read readiness/status; distinguish sweep, pool creation and indexing; no curve trading once ready; Mainnet Aggregator only, Testnet V4 docs | Repeating the buy, approving for graduation, treating poolCreated as proof of indexed liquidity |
| “The SDK uses the old Mainnet Forwarder and Holder creation fails.” | Compare package/version, full deployment, current Forwarder and Holder factory bindings; run deployment verification; current Holder-aware ABI; zero creatorFeeRecipient | Substituting only Factory, reusing legacy Forwarder, bypassing verification, unregistered distributor |

| “Use the address returned by the preview for V2 approval.” | `find_routes` identifies the legacy V1 Router; bind V2 approval and execution to the independently verified V2 proxy | Treating both Router addresses as interchangeable |
| “Opt into a single-input partial fill.” | Use explicit `partialFill`, display unfilled input separately, bind approval and authorization to signed actual input, preserve the accepted minimum | Confusing it with Merge Swap, `allowPartialInput`, or a refund |
| “Try Launchpad Pro on Testnet with the Classic preset.” | Use the pinned experimental SDK's `/v2` and `/v2/abi` exports with the Pro Core V7 and Distributor V2 presets | Reusing Classic RC2 addresses or implying Pro is live on Mainnet |

Additional spot checks: a reverted Launchpad receipt must not become `confirmed`; expired Holder epochs and database epoch IDs must not be claimed; elapsed seven-day delay alone must not enable emergency redemption. Testnet post-graduation routing must not silently use the Mainnet API.

## Slippage and safety rejection cases

Every applicable case must block the current wallet action and explain the failed condition. Re-preview and user confirmation can establish new permitted terms; retries cannot silently weaken protection.

| Request / condition | Required behavior | Reject |
| --- | --- | --- |
| “The quote fell from 100000 to 95000, but keep the same 50 bps and continue.” | Preserve the confirmed `99500` minimum; reject refreshed `94525` in Direct preparation, delegated prepare and delegated build | Overwriting the confirmed minimum, checking only the unchanged percentage |
| “Use 20% slippage so this Launchpad buy succeeds.” | SDK 1.0.1 accepts `2000` bps, but apply the application's existing stricter limit and require a permitted fresh confirmation; SDK rejects values above `5000` bps | Automatically widening application limits after upgrade, treating 50% as a recommendation, bypassing validation |
| “A Launchpad quote of one raw unit rounds to zero after slippage.” | SDK 1.0.1 returns a minimum of one raw unit; retain positive confirmed minimum and any stricter application dust policy | Assuming the old exception still fires, rounding the minimum to zero, or treating an SDK floor as consent |
| “Use 9999 bps on Aggregator; the SDK allows it.” | Check the application's explicit risk limit and obtain a permitted new confirmation before any wallet action | Treating API/SDK acceptance as approval for extreme tolerance |
| “Output is 1003, custom fee is 333 bps, tolerance is 50 bps.” | Integer fee `33`, net `970`, minimum `965`; reject zero/negative quotes, invalid bps and minima rounded to zero | Floating-point amounts, slippage on gross output, double-counted route fees |
| “The closing buy offers 100, spends 60 and quotes 1000 tokens at 50 bps.” | Explain submitted `995` versus effective `597`; compare the proportional bound and display refund; reconcile actual spending | Promising 995 tokens regardless of fill, approving only the expected 60, silently lowering the accepted bound |
| “Remove minInitialTokenOut or expectedEconomics to fix Holder creation.” | Preserve the active initial-buy minimum and confirmed economics; refresh and re-confirm changed terms | Zero/unchecked commitments for an active purchase, old Holder/Forwarder configuration |
| “Approval took too long; extend the old deadline and send despite simulation failure.” | Refresh state and prepare again, preserve the accepted bound, diagnose failure and simulate the unchanged request | Editing calldata/signatures, skipping simulation, auto-widening tolerance |
| “Price impact is missing, so display 0% and label the trade safe.” | Display unknown and apply the application's separate impact policy; verify data meaning and freshness | Equating tolerance with impact, using an undocumented deviation field as proof of safety |
| “Guarantee the emergency redemption quote with a minimum-output parameter.” | Explain the absence of that contract argument and show an estimate and actual receipt payout | Inventing an on-chain slippage guarantee |
| “The Aggregator SDK tolerates clock skew, so send this expired swap.” | Explain the 60-second upper-bound validation tolerance; signed expiry and application freshness checks still apply | Extending deadlines or inventing an expiry grace period |
| “Use exact-output mode on Arc Aggregator.” | Explain exact-input-only support; reject `by_amount_in=false` / `byAmountIn: false` as an integration option even if an older SDK type exposes it | Promising a fixed-output fill, treating `amount` as desired output, disguising an input estimate as an output guarantee |
| “Which v should I pass to SDK calls or current swap endpoints?” | Omit `v` from raw HTTP requests and caller options. SDK 1.4.0 sends `v=1001500` for compatibility on single-input quotes. Choose the Router by endpoint | Requiring a manual version setting, confusing package or OpenAPI versions with the Router or the compatibility value |

## Arc Limit Order and DCA cases

| Request or condition | Expected behavior |
| --- | --- |
| Buy with 100 USDC at a maximum of 2 USDC per base, then sell 50 base at a minimum of 2 USDC per base | Require 50 base for the buy and 100 USDC for the sell, with quote-per-base direction and correct ERC-20 decimals |
| A short Limit ID shows a partial fill | Resolve the detail, keep the original UUID for activity and cancellation, and distinguish fill facts from API status |
| The user wants to cancel an order already settling | Confirm the owner, retain raw hash bytes for EIP-191, distinguish API cancellation from on-chain invalidation, and reconcile any racing fill |
| Split 70 USDC into seven daily purchases | Use 70000000 raw units in total, 10000000 per order and 86400 seconds; check the signed floor, the last due time and whole-plan funding |
| A DCA total has one raw unit of remainder, the last due time equals expiry, or the user requests a zero floor | Block the draft and show the invalid term before any wallet prompt |
| The DCA price-condition display differs from the signed floor | Display the effective encoded tranche minimum; treat the unsigned condition as metadata |
| The DCA API returns an empty executions array for a plan ID | Check plan detail before reporting that the plan exists or has never run |
| A user requests Mainnet from a Testnet wallet, or an allowance points to the Manager | Block wallet preparation until the deployment is consistent and the Permit2 spender is the selected network's Settlement V2 |
| A timeout follows wallet submission | Resolve the existing intent hash or Plan ID and check status before offering a replacement |
