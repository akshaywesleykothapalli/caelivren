# Caelivren capability audit — 6 December 2026

Scope: current local review/privacy-cleanup at 23422ef, public production preview and existing Sepolia proof. No new transaction, repository publication or feedback submission. Status meanings: **LIVE** = independently demonstrated on public Sepolia or hosted service; **LOCAL** = implemented in wallet-enabled app / fork or contract tests, not proven in the stated public scenario; **PARTIAL** = narrower demo scope; **MISSING** = no end-to-end capability located.

## Product claims
| Capability | Status | Actual scope / evidence |
|---|---|---|
| ENS supplier resolution and endpoint discovery | LIVE | Both demo names registered; address must match expected or immutable recipient; manifest identity, chain, tokens, fees validated. Same owner for both names; no independent supplier marketplace. |
| Agent context and web service pointer | LIVE | ENS-AGENT-VERIFY.json, verified at finality. |
| MCP on-chain endpoint record | LIVE | Fresh finalized Universal Resolver read block 12281741 returned https://caelivren-supplier.pages.dev/mcp; HTTP tools/list 200 returned discover_and_plan and inspect_governance. Transaction hash not provided, no claim of exact receipt verification. |
| AI-assisted planning | LIVE / PARTIAL | Cloudflare Llama 3.3 hosted model; only fixed supplier, input amount and two objective choices. Server filters deterministic nondominated candidates and verifies the objective; AI cannot authorize anything. |
| Natural-language intent parsing | MISSING | No free-text prompt or arbitrary financial task; parseAgentRequest requires exact amount and goal keys. |
| Real-time Uniswap discovery | LIVE | V3 Factory, QuoterV2, two WETH/USDC fee tiers, liquidity and tick reads. Exact-input, 1% slippage. No universal aggregator, V2/V4, multihop, dynamic input search or Trading API. |
| Real supplier payment | LIVE (testnet) | 0.00015 WETH -> 7.014287 test USDC, mined settlement a7010ef91535393fbdf137b16a613c2d578e735988b820ae5dc3f4ce7ae79141. Both parties test identities under one operator. |
| Consent frontier and minimum exceptions | LIVE | src/protocol/solver.ts uses distinct authority count and amountIn for Pareto dominance. Quoted output is a subsequent selection tiebreaker, not a Pareto dimension. In live route demo same input both fees. No global economic optimality. |
| Three policy domains | LIVE / LOCAL | Enrolled treasury/supplier/security signer addresses; public settlement used one Treasury exception. Supplier-only, security-only, two independent exceptions, zero exceptions proven by Solidity tests, not claimed as additional public settlements. |
| Immutable caps, recipient/token/pool/floor/deadline | LIVE / LOCAL | Executor enforces registered bounds, exact signed plan and current policy; contract tests cover failures. Public preview cap rejection and previous public success/rejections. Actual public cap refusal matrix includes read-only simulation, not all mined. |
| Exact plan-bound consent | LIVE | Governed public settlement consumed one valid Treasury exception; signatures bind plan, policy version, authority, nonce, time window. |
| Bloxchain role separation | LIVE | Owner sign-only / broadcaster execute-only; exact selector/target audit and wrong-role mined revert; enrollment permission revoked. Single human operates roles in demo; no independent employees. |
| Routine execution with no additional policy exception | LOCAL | test_BaseAuthorizedPlanNeedsNoDelta. Governed account signing/submission still required. No automatic payment bot. |
| Cancel / replay / audit | LIVE / LOCAL | Finalized cancellation and wrong-role rejection, on-chain replay and signature refusal evidence; durable local lifecycle, idempotency and audit validated by HTTP fork. |
| Policy editing and signer rotation | LOCAL / PARTIAL | PolicyRegistry supports authority-scoped update/pause/rotate and epoch enforcement; tests prove stale consent rejection. No complete general-purpose policy-management UI or public rotation workflow. |
| User-defined arbitrary payment bounds | PARTIAL | Generic contracts and registration API encode hard terms, local demo UI uses preset amount/cap/floor/fees/deadline. Public preview accepts only amount up to demo cap; no registered intent created. |
| User-defined organizations / treasury onboarding | PARTIAL | BasicAccount creation and setup controls exist, context hard-wired to PUBLIC_SETUP and verified deployment evidence. No generalized tenant onboarding/supplier directory. |
| Multiple independent suppliers / organizations | MISSING | Backend can resolve caller-supplied supplier name against registered immutable recipient, contract types reusable. No verified second independently controlled supplier or tenant UI/workflow. |
| Autonomous agent-to-agent commerce | PARTIAL | MCP external read-only tools, no agent self-payment, negotiation, service delivery or wallet execution. |
| Recurring payments / scheduling | MISSING | No scheduling/payment automation or periodic execution workflow. |
| Invoice management / procurement | MISSING | Minimum output constraint only; no invoice entities, upload, catalog, reconciliation against vendor invoices or order fulfillment. |
| Public full wallet-enabled service | MISSING | Cloudflare public demo read-only, Next.js authenticated app/SQLite runs locally. |
| Mainnet / independent audit / production operations | MISSING | No mainnet deployment, real funds, independent security certification, SLA, multi-tenant ops, production abuse/rate controls. |

## Critical distinctions
- Public UI and MCP use actual live facts and assisted planning, not execution. They do not pass the AI recommendation into a user-approved registered-intent workflow automatically. Local app builds its own deterministic candidates, collects exact consent and submits through the user's wallet.
- Fee-tier 1% and dollar-cost examples are illustrative, not live supported routes. Live fixed WETH input is not a variable-cost exact-output solver.
- The solver's actual dominance rule counts distinct signers, not which specific signer is required. Equal count with cheaper input can dominate another plan even if authority identity differs. The prior illustrative A/B/C table should not be used as an exact description of frontier status; C dominates A and B under that numerical rule assuming the same output requirements and both eligible.
- All previously listed industries are prospective applications; no verified corporate, DAO, cloud supplier, marketplace or ecommerce adoption.
- Existing public settlement is historical; no claim it was produced by the later hosted LLM, which was added afterward.
- 167 application tests, 34 Solidity tests including 1,000 cap fuzz runs, 16 parity assertions, production builds and HTTP fork rehearsal previously passed. A test pass is not an independent production security audit.

## Next engineering gaps in recommended order
1. Natural-language bounded intent input -> structured deterministic draft with human review; no arbitrary execution.
2. Connect public AI recommendation to local authenticated registered-intent workflow through explicit re-discovery and exact plan hash verification; never transfer recommendation as authorization.
3. User-configurable hard bounds and policy UI with signer-scoped permissions; make supported assets and routes explicit.
4. Supplier/agent directory and separate supplier onboarding; validate independent counterparties and manifest changes.
5. General multi-treasury onboarding, tenant isolation, audit and custody/security model.
6. Broader quote route/amount search and honest economic trade-off criteria, then invoice/service workflows and controlled automation.
