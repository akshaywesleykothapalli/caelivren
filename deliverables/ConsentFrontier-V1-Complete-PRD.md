# ConsentFrontier V1 Implementation PRD

Consolidated requirements and engineering specification

5 December 2026, Asia/Kolkata

Status: specification package. No application or smart contracts have been implemented, compiled, tested or deployed by this documentation task. Sponsor integration and eligibility are pending evidence.

This consolidated edition includes all 22 repository documents. Machine-readable EIP-712 types, OpenAPI, JSON Schema, SQLite DDL and synthetic fixtures are supplied separately in spec/. Editable Markdown files are the repository source of truth.


# ConsentFrontier V1 product requirements

Version 1.0 specification. Owner: project builder; named implementation owners to be assigned in the milestone ledger. Evidence cutoff: 5 December 2026, Asia/Kolkata. No software completion or prize eligibility is asserted.

## Introduction and vision

Autonomous commerce needs a way to resolve incompatible permissions without permanently expanding an agent's authority. ConsentFrontier is a protocol SDK with a reference application: discover, diagnose, propose, consent, settle. The product presents concrete economic alternatives and the exact independent consents each requires.

The initial scenario is one treasury agent paying one ENS-discovered supplier. Treasury controls spending, supplier controls accepted payment assets and invoice terms, security controls eligible route fees. Their signers are distinct addresses. Independence means separate authorization keys and policy domains; it does not prove separate organizations or freedom from collusion.

## Problem evidence and hypothesis

Cryptographically bound mandates are already developed in [AP2's authorization framework](https://ap2-protocol.org/ap2/agent_authorization/). [Bloxchain](https://docs.bloxchain.app/) provides governed operations. [YourTurn 2.0](https://ethglobal.com/showcase/yourturn-2-0-od7iw) describes bounded delegated tasks subject to separate provider rules. These primary sources establish relevant engineering needs and substantial prior art. They do not measure how often our target users encounter resolvable policy conflicts.

Hypothesis: presenting competing plan-specific exceptions will let a treasury operator complete a blocked purchase with less authority expansion and clearer review. Customer demand, willingness to pay, frequency of conflicts and productivity improvements are unvalidated. Conduct three structured interviews after the demo; see the interview template. No revenue forecast or market-size claim is justified.

## Product outcome

A user enters a bounded payment intent. The system retrieves live identity records and real pool quotes, reports the frozen candidate space, rejects plans violating immutable constraints, shows exact policy conflicts and signs only a selected plan's deltas. Settlement succeeds only after all current requirements hold. A second plan for the same intent cannot settle after the first.

## Personas and jobs

| Persona | Job | Control | Success |
| --- | --- | --- | --- |
| Treasury operator | Complete a purchase within a hard ceiling | Budget policy and its signer | Exact exception is visible and cannot exceed intent ceiling |
| Supplier representative | Receive agreed asset and amount | Asset acceptance and invoice policy | Only signer-controlled terms can be amended |
| Security reviewer | Permit a specific route exception | Fee-tier policy | No alternate target or arbitrary calldata can be substituted |
| Autonomous buyer agent | Discover and compare viable plans | Read/propose tools only | Can progress a blocked intent without private signing keys |
| Judge/developer | Reproduce protocol properties | Test environment | Allowed and rejected transactions have inspectable evidence |

## MVP scope

P0: one Ethereum Sepolia treasury governed account; three EOA authorities; two supplier-quoted payment assets; one input asset; two allowlisted v3 fee tiers; at least two genuine competing quotes when liquidity permits; deterministic candidate/delta enumeration; plan-bound EIP-712 Consent Deltas; immutable intent caps; current policy epochs; atomic settlement; replay and intent locks; ENSv2 discovery; functional UI and live demo.

The account is the caller of the ConsentExecutor. A prior governed allowance allows the executor to pull bounded input; only the executor temporarily approves the pinned Uniswap router. Account permission configuration must stop the agent from directly transferring tokens or changing allowances. Bloxchain integration is an M0 feasibility gate, not an assumed SDK feature.

P1/stretch: agent tool-calling negotiation, ERC-1271 authorities, richer ENS standard records, multiple governed accounts, additional same-chain routes, revocation batches, richer audit export. Local Ollama is optional. A scripted discovery loop remains useful but must not be described as an LLM.

## Non-goals

No token, general marketplace, production treasury custody, bridges, cross-chain atomicity, exact-output swaps, partial fills, arbitrary multicalls, fee-on-transfer/rebasing tokens, native ETH settlement, custom model training, private approvals, new consensus, new mathematical optimization algorithm, globally optimal routing, delivered-service guarantees or dispute arbitration.

## Success and release gates

| Outcome | Measurable gate | Trace |
| --- | --- | --- |
| Discover genuine choices | At least two quote-backed alternatives from recorded pool/block reads; one real swap | FR-02, FR-12, T-02 |
| Explain minimal consent | Removing each returned atom makes that fixed plan unauthorized; independently checked | FR-05, T-04 |
| Preserve consent binding | Mixed-plan, stale-policy, expired and replay attempts all revert | FR-08 to FR-11, T-06 to T-12 |
| Prevent double payment | Two concurrent plans produce at most one settled intent | FR-11, T-12 |
| Prove account governance | On-chain allowed action and rejected unauthorized action | FR-13, G-PC |
| Meaningful identity | Registered ENSv2 names resolve into the live discovery flow | FR-01, G-ENS |
| Reviewable demo | Live app, explorer evidence and completed evidence ledger | G-DEMO |

No requirement is marked passed at documentation handoff. Estimates in the roadmap are planning budgets, not measured completion times. Prior AI-assessed scores (80/100 overall, 70/100 AI function) are historical subjective judgments; they are not product metrics, organizer scores or winning probabilities.

## Priorities and precision

All amounts are unsigned base-unit integers, all deadlines UTC Unix seconds, and all comparisons exact. UI decimal display must round only for display and retain exact values in review. Completion takes priority over stretch AI features. Submission facts are centralized in document 12; the deadline must be checked again before submission.


# System architecture

## Components and trust

| Component | Responsibility | Trust boundary |
| --- | --- | --- |
| Next.js web app | Intent, frontier, signing review and receipts | Untrusted display; wallet signs typed data |
| API/orchestrator | ENS discovery, quote collection, solver jobs, persistence | Cannot authorize or settle unapproved plans |
| Shared TypeScript protocol package | ABI encoding, EIP-712 definitions, deterministic policy evaluator | Must match Solidity vectors |
| SQLite | Cached plans, signatures and event projections | Cache only; chain is settlement authority |
| ENSv2 adapter | Resolve provider endpoint and metadata | Discovery hints, not enrollment authority |
| Uniswap adapter | Quote pinned v3 pools, encode one swap | Economic evidence; execution rechecks minima |
| Bloxchain adapter | Submit governed account operation and track lifecycle | SDK calls/version/lifecycle validated in M0 |
| PolicyRegistry | Current epochs, signers and policy contents | Governed updates, never LLM output |
| ConsentExecutor | Verify intent/deltas and execute one swap | Custom unaudited contracts until reviewed |
| Governed account | Own input assets, authorize executor call | Owner/recovery remain root trust |

```mermaid
flowchart LR
  UI[Intent and exact-plan review] --> API[Discovery and deterministic solver]
  API --> ENS[ENSv2 registered provider records]
  API --> Q[Uniswap v3 pool and Quoter reads]
  UI --> W[Independent signer wallets]
  W --> UI
  UI --> B[Bloxchain SDK governed request]
  B --> A[Governed treasury account]
  A --> X[ConsentExecutor]
  X --> P[Current PolicyRegistry]
  X --> U[Pinned Uniswap v3 router]
  U --> S[Supplier recipient]
  X --> E[Events and receipt projection]
```

## End-to-end sequence

1. Governed account registers immutable intent bounds in executor. Fixture mode may simulate this, clearly labeled.
2. API resolves registered supplier name at recorded block; normalizes endpoint and fetches bounded metadata. On-chain supplier policy supplies authoritative accepted-asset terms; ENS cannot replace it.
3. Adapter enumerates two output assets by two fee tiers (up to four defaults), quotes each at one block and records failures rather than inventing routes. Broader candidate cap is 12.
4. Solver freezes candidate/delta universe, evaluates hard constraints, computes fixed-plan inclusion-minimal sets and candidate-relative Pareto status.
5. User selects one exact plan. Each required authority receives the complete typed plan and its own delta. Signing another plan never changes this plan's status.
6. Bloxchain account submits its exact executor call under configured on-chain permissions. If the upstream lifecycle queues, request completion triggers a fresh preflight; quotes may expire while queued.
7. Executor checks live state, consumes replay keys, pulls input from the account, executes pinned swap and checks recipient output. Any failure reverts all settlement changes.
8. Receipt worker records transaction and block hashes; UI distinguishes submitted, included and confirmed. Reorgs invalidate projections.

## Repository layout to implement

```text
apps/web/                     Next.js routes and review screens
packages/protocol/src/        types, hashes, policy evaluation, solver
packages/adapters/src/        ens, uniswap, bloxchain, optional llm
packages/db/                  migrations and SQLite repository
contracts/src/                PolicyRegistry, ConsentExecutor
contracts/test/               unit, fuzz, invariants, fork tests
contracts/script/             deployment and policy bootstrap
scripts/                      preflight, evidence export, version capture
spec/                         normative schemas and fixtures (present)
docs/                         implementation specs (present)
templates/                    evidence records (present)
```

Application directories above are proposed, not created implementations. Prefer a single Next.js process and one SQLite writer on the M4 machine. No microservices, Docker fleet, graph database or autonomous key custody is required.

## Recovery and observability

Correlation keys: intentId, planHash, snapshotId, requestId, Bloxchain operationId and txHash. Store structured error codes and durations, never private keys. A worker restart reconstructs submitted transactions from chain events and stored hashes. An HTTP timeout does not prove transaction failure. Pause discovery on RPC inconsistency; never fall back from a chain failure to fixture execution without explicit mode change.


# Protocol specification CF-1

Normative terms MUST, MUST NOT and SHOULD apply to the proposed implementation. This is a design contract, not deployed code. JSON files under spec/ define interoperable wire types; this document defines their meaning. A change to the type strings requires a protocol version change.

## Authority and intent model

An intent is created on-chain by its governed treasury account. It commits to account, supplier recipient, input token, absolute spending ceiling, absolute deadline and a hash of immutable constraints. intentId = keccak256(abi.encode(chainId, executor, account, accountIntentNonce)); the executor allocates and increments accountIntentNonce during registration. The caller cannot supply an already used intentId.

Hard constraints: chainId, executor, account, recipient, tokenIn, absoluteMaxInput, intent deadline, permitted output-token universe, minimum invoice outputs per asset, permitted pool universe and permitted fee universe. Store the small hard-constraint object in executor storage at registration; hardConstraintsHash is the EIP-712 hashStruct of the canonical HardConstraints object, including its type hash and array hash rules (document 09). The object is in spec/eip712-types.json and document 09. Never hash free-form JSON. Protocol V1 has no method that relaxes intent bounds or changes a registered intent.

Three policy domains are registered for each account: TREASURY, SUPPLIER and SECURITY. policyId = keccak256(abi.encode(account, uint8(domain))). Each has exactly one current EOA signer and a monotonically increasing uint64 version. Signers MUST be distinct, nonzero and enrolled through governed configuration. Supplier-domain edits require the current supplier signer; treasury/security edits require their current domain signers. Initial domain enrollment requires the governed account. Domain signer rotation increments its version. Policy contents are stored in the registry and versioned together, including accepted terms for each asset.

Recovery and root administrators can change enrollment through the separately governed administrative path and increment all affected epochs; this is outside the Consent Delta guarantee and must be disclosed. No policy change may exceed an intent's hard constraints. A current policy can intentionally make an existing intent unexecutable.

## V1 policy predicates and delta atoms

| Domain | Base predicate | Allowed exception | Delta kind and fields |
| --- | --- | --- | --- |
| Treasury | plan.amountIn <= policy.maxInput | Raise allowed amount for this plan, up to intent hard cap | 1 MAX_INPUT: asset=tokenIn; oldValue=policy.maxInput; newValue=plan.amountIn |
| Supplier | output asset accepted and minAmountOut >= invoice minimum | Accept one otherwise unaccepted asset already inside hard output universe and with a registered invoice minimum | 2 ACCEPT_ASSET: asset=tokenOut; oldValue=0; newValue=1 |
| Security | selected fee tier is policy-allowed | Allow selected fee in hard fee/pool universe | 3 ALLOW_FEE: asset=zero address; oldValue=0; newValue=fee (uint24 encoded as uint256) |

Plan amountIn must be positive; tokenIn and tokenOut differ. Output minimum must meet the immutable invoice floor and the current supplier floor (max of the two). Invoice floors cannot be relaxed by any delta. A supplier may decline consent or update a floor, causing new planning. Base policy has no other implicit relaxable predicates. Duplicate kinds/policyIds in one plan are rejected. V1 maximum three required atoms; the solver's cap of eight allows reserved future kinds without enabling them on-chain.

Delta semantics: a signature is a conditional, single-use exception for one predicate of one policy version of one exact plan. It does not mutate the registry, create session-wide permission, authorize future plans or override governance holds. Unnecessary, unknown, duplicate or mismatched deltas MUST be rejected. All required deltas must be present, from their own currently enrolled authority. Approval threshold is one signer per violated domain, never a generic 2-of-3 vote.

## Canonical plan commitment

Addresses are ABI addresses; numbers are uints; byte strings are raw bytes. Lowercase/checksum is a UI concern. Do not concatenate decimal strings, sort JSON keys or use abi.encodePacked for structured records.

```text
PolicyRef(bytes32 policyId,uint64 version)
POLICY_REF_TYPEHASH = keccak256(UTF8(the exact string above))
refHash = keccak256(abi.encode(POLICY_REF_TYPEHASH, policyId, version))
policyRoot = keccak256(concat(refHash_TREASURY, refHash_SUPPLIER, refHash_SECURITY))
```

Order is domain order 1,2,3, NOT address sorting. All three versions are included even if their policies are already satisfied. Concat here is exactly 96 bytes of three bytes32 hashes. Policy IDs must match registered account/domain IDs and versions must equal current on-chain versions.

```text
SettlementPlan(bytes32 intentId,address account,address recipient,address tokenIn,address tokenOut,uint256 amountIn,uint256 minAmountOut,uint24 fee,uint160 sqrtPriceLimitX96,address router,address pool,bytes32 callDataHash,bytes32 policyRoot,bytes32 hardConstraintsHash,bytes32 quoteHash,uint64 quoteBlock,uint64 deadline,bytes32 planNonce)
```

planStructHash = keccak256(abi.encode(PLAN_TYPEHASH, fields in exact order)). Domain = EIP712Domain(string name,string version,uint256 chainId,address verifyingContract), with name="ConsentFrontier", version="1", chainId=execution chain and verifyingContract=ConsentExecutor. planHash = keccak256(0x1901 || domainSeparator || planStructHash). planNonce is an unpredictable 32-byte proposal identifier chosen before signing; it is not a substitute for intent settlement or delta nonce locks.

router MUST equal executor's immutable router. pool MUST equal pinned factory.getPool(tokenIn,tokenOut,fee), be in intent's hard pool universe, and contain the expected token pair. V1 sqrtPriceLimitX96 MUST be zero. Deadline is enforced by executor and must not exceed the intent deadline. V1 targets SwapRouter02 exactInputSingle, which has no deadline in its parameter tuple; do not confuse this ABI with the older SwapRouter ABI.

callData is reconstructed on-chain as abi.encodeCall(ISwapRouter02.exactInputSingle, (tokenIn,tokenOut,fee,recipient,amountIn,minAmountOut,sqrtPriceLimitX96)). callDataHash = keccak256(callData). Reject any supplied commitment that differs. No arbitrary user-supplied target, selector, multicall, native value or trailing calldata is executable.

```text
QuoteEvidence(address pool,uint256 amountIn,uint256 quotedAmountOut,uint64 blockNumber,bytes32 blockHash,uint64 validUntil)
```

quoteHash is keccak256(abi.encode(QUOTE_TYPEHASH, fields in that order)). QuoteEvidence is committed context, not a provider signature or proof of a future price. plan.quoteBlock must match evidence.blockNumber; deadline <= validUntil. quoteBlock must be a past block less than 256 blocks old and blockhash(quoteBlock) must equal evidence.blockHash at execution. This intentionally invalidates stale quotes and quote reorgs. Router output minimum and recipient balance delta enforce actual economics; quote claims alone never authorize payment. Quote amountIn/pool must match plan; quotedAmountOut >= minAmountOut. Quote refresh, output minimum change or deadline extension creates a new planHash and requires fresh deltas.

## Consent Delta signing

```text
ConsentDelta(bytes32 planHash,bytes32 policyId,uint64 policyVersion,address authority,uint8 kind,address asset,uint256 oldValue,uint256 newValue,uint256 nonce,uint64 validAfter,uint64 validUntil)
```

The domain is the SAME executor domain as the plan. Delta digest uses EIP-712 struct hashing and 0x1901 prefix. ECDSA recovery must reject malformed signatures, noncanonical high-s signatures and zero signer. V1 only EOAs; contract wallets are explicitly unsupported as policy authorities until ERC-1271 is implemented and tested. The treasury Bloxchain account is not one of these delta-signing EOAs.

nonce is scoped to (policyId, authority), an arbitrary unused uint256, not a global sequential account transaction nonce. usedNonce[policyId][authority][nonce] blocks reuse on any plan. Signers may burn a nonce on-chain or cancel an intent through permitted paths before settlement. Only mined revocation counts; mempool order remains a risk. validAfter <= block.timestamp <= validUntil <= plan.deadline; zero/unbounded expiry rejected. validUntil-validAfter <= 900 seconds is the V1 maximum consent lifetime. Old policy versions invalidate signatures even when a policy loosens.

Approvals may be collected in any order, then serialized in TREASURY/SUPPLIER/SECURITY order with satisfied domains omitted. Never reinterpret an ACCEPT_ASSET signature as treasury permission. Every delta must carry the exact final planHash, and its computed predicate fields must equal the expected atom.

## Atomic execution algorithm

1. nonReentrant; require msg.sender == plan.account and the registered account; plan.intentId active; chain/domain/addresses match; account is not paused.
2. Recompute intent hard hash, current policyRoot, quoteHash, canonical calldata and planHash. Verify deadlines, quote age/block hash, hard constraints and pool identity.
3. Derive required atoms from current policies. Require exactly those deltas; recover and verify authority, kind, asset, old/new values, version, nonce and timing.
4. Mark intent SETTLED, consumedPlan[planHash]=true and all used nonces BEFORE external calls. Reverts roll these marks back. This state is provisional until transaction completes.
5. Snapshot input balances at account/executor and output at recipient. Pull exactly amountIn from account using SafeERC20 transferFrom. Require actual received input == amountIn.
6. Set router allowance to exact amountIn (reset if needed). Invoke reconstructed single swap; do not catch and ignore a revert. Reset allowance to zero afterward. Require account input decrease exactly amountIn, executor input returned to prior baseline and recipient output increase >= minAmountOut. Reject unsupported token behavior.
7. Emit IntentSettled with intentId, planHash, account, recipient, tokenIn, tokenOut, amountIn, measuredAmountOut and policyRoot; emit each consumed delta digest. No further plan for the intent can execute.

Any failure reverts nonce consumption, state, token transfers and events atomically. A failed transaction can be retried only while all original constraints still hold. An HTTP timeout requires receipt reconciliation before retry. Settlement of economic assets does not prove service delivery.

## Minimality and bounded frontier

Freeze C (candidate plans), U (eligible delta atoms), policy snapshot, quote blocks and solver version. C <= 12 and U <= 8; reject an oversized request rather than silently truncating it. Default generator is two assets x two fees, with quote failures retained in diagnostics. All candidates MUST have genuine quote evidence in live mode; none is invented to populate a card.

For each hard-feasible p, enumerate subsets S of its eligible U in increasing cardinality then canonical kind order. authorized(p,S) is a deterministic evaluation of all base predicates with exactly S substituted. Accept S only if authorized and no proper subset is authorized. Superset monotonicity holds for the V1 independent predicates; the oracle tests should enumerate all proper subsets anyway. In V1 each failed predicate has one exact repair, so the fixed plan normally has one inclusion-minimal required set R(p).

Inclusion-minimal: no strict subset of the SAME plan's set suffices. Minimum cardinality: fewest atoms among feasible sets for a stated comparison domain. These are different definitions. Cross-plan set comparisons can use abstract predicate labels only for explanations; signatures remain incomparable, plan-bound artifacts. Do not discard a cheaper two-consent plan merely because a one-consent plan exists.

Pareto frontier: among hard-feasible candidate/set pairs, compare vector (number of distinct required authorities, amountIn in the common tokenIn base units, estimated gas units). Lower is better; x dominates y when x is no worse in every dimension and strictly better in at least one. Gas is a quote-time estimate, not a guarantee. When gas is missing, mark dominance unknown instead of treating it as zero. Preserve ties, sort equal vectors by planHash for reproducibility. No cross-token cost ranking, subjective risk score or global optimum is claimed.

Worst-case evaluation budget is 12 * 2^8 = 3,072 subsets plus subset-minimality checks and at most 144 dominance comparisons for V1's one result per plan. If generalized to multiple minimal sets per plan, apply a result cap of 96 and disclose incompleteness on reaching it. V1 can refuse that mode. A timeout returns INCOMPLETE and prohibits claims of complete enumeration. Execution security never depends on the solver's completeness.

## State machine

On-chain intent: NONE -> ACTIVE -> SETTLED or CANCELLED. ACTIVE becomes logically EXPIRED once its immutable deadline passes. Only the governed account may cancel; cancellation does not require consuming deltas. SETTLED/CANCELLED cannot return to ACTIVE.

Off-chain plan: DISCOVERED -> DIAGNOSED -> AWAITING_CONSENT -> READY -> GOVERNANCE_PENDING -> SUBMITTED -> INCLUDED -> CONFIRMED. HARD_REJECTED, STALE, EXPIRED and FAILED are visible branches. READY is a projection and must be recomputed before submitting. Governance approval does not freeze policy, price or consent validity. A changed quote creates a distinct plan. Policy edits mark affected plans STALE. A plan can be superseded in the UI without revoking signatures; use on-chain cancellation/nonce burn to revoke them. Reorg returns INCLUDED to SUBMITTED or ORPHANED; authoritative on-chain intent state wins.

[EIP-712](https://eips.ethereum.org/EIPS/eip-712) defines structured hashing but supplies no application replay protection. The nonce, expiry, policy and intent mechanisms above are our application-level requirements.


# Functional requirements and acceptance criteria

P0 means release-blocking. P1 is stretch and cannot substitute for P0 evidence. All statuses at handoff: NOT RUN. Tests reference document 14; gates reference document 12.

| ID | Priority | Requirement | Measurable acceptance criterion | Verification |
| --- | --- | --- | --- | --- |
| FR-01 | P0 | Discover supplier/agent via ENSv2 | At least two registered names resolve; one endpoint change affects discovery without code edits; missing/malformed records fail closed | T-01, G-ENS |
| FR-02 | P0 | Collect actual alternatives | >=2 live quote-backed plans across assets or fee tiers; quote pool, block, amounts and expiry retained | T-02 |
| FR-03 | P0 | Create immutable bounded intent | Account registration binds all hard fields; every later attempt to exceed/alter a field reverts | T-03 |
| FR-04 | P0 | Diagnose independent policies | Every candidate lists failed predicate, policyId/version, enrolled authority and exact exception; distinct domain signers required | T-03, T-05 |
| FR-05 | P0 | Return inclusion-minimal sets | Full subset oracle agrees for all supplied fixtures; deleting any atom causes failure for its fixed plan | T-04 |
| FR-06 | P0 | Return bounded Pareto frontier | Compare stated 3-dimensional vector; ties retained, dominated fixture marked; unknown gas labeled; candidate manifest exported | T-04 |
| FR-07 | P0 | Present exact-plan signing | Review includes full plan plus own delta, exact numbers and expiry; signing Plan A cannot update Plan B | T-06, T-18 |
| FR-08 | P0 | Verify all required consents | Missing, duplicate, unnecessary, wrong-domain and wrong-signer deltas revert; zero required deltas works only for base-authorized plan | T-07 |
| FR-09 | P0 | Enforce plan binding | Altering each signed plan field or mixing individually valid A/B signatures reverts | T-06 |
| FR-10 | P0 | Enforce live policy and timing | Any policy epoch change, quote reorg/age breach, future delta or expired plan/delta reverts | T-08, T-09 |
| FR-11 | P0 | Single settlement and nonce use | At most one successful settlement per intent across all plans and concurrent submissions; nonce replay rejected | T-10, T-12 |
| FR-12 | P0 | Genuine Uniswap settlement | Official v3 router receipt and pool Swap event; recipient output delta >= minimum; input debited from governed account | T-13, G-UNI |
| FR-13 | P0 | Governed execution | Agent direct transfer/configuration attempt denied on-chain; legitimate account->executor call succeeds; bypass executor call reverts | T-14, G-PC |
| FR-14 | P0 | Cancel or revoke | Authorized cancellation/nonce burn prevents subsequent settlement; unauthorized caller fails | T-11 |
| FR-15 | P0 | Audit lifecycle and recover | Restart/retry does not duplicate intent payment; UI shows hashes, amounts, policy epochs and confirmations | T-15 |
| FR-16 | P0 | Truthful live/fixture modes | Every screen/export labels mode; live outage never silently substitutes fixtures; no success before receipt | T-18 |
| FR-17 | P0 | Atomic failure | Failed swap leaves intent, delta nonces, account balances and allowances unchanged | T-13, T-16 |
| FR-18 | P1 | Tool-calling agent | Trace shows bounded discover->quote->evaluate tool calls; schema-invalid outputs rejected; keys never exposed | T-17 |
| FR-19 | P1 | Local inference option | Small local model produces valid proposals within measured budget or system returns to deterministic workflow | T-17 |
| FR-20 | P0 | Reproducible developer handoff | Fresh checkout follows setup, records versions, builds and runs all P0 checks; actual results attached | G-REPRO |


# Non-functional requirements

These are proposed targets. No performance, availability or security measurement has been run for the application.

| ID | Quality | Target / acceptance criterion | Measurement |
| --- | --- | --- | --- |
| NFR-01 | Authorization integrity | Zero successful unauthorized settlements across required unit/fuzz/adversarial suite | T-06 to T-16 |
| NFR-02 | Determinism | Same snapshot/candidate manifest produces identical normalized solver output in 100 repeats | T-04 |
| NFR-03 | Bounded computation | <=12 candidates, <=8 atoms, <=3,072 subset evaluations in V1; reject out-of-bound requests | Solver counters |
| NFR-04 | Solver latency | p95 <=250 ms excluding RPC/LLM on M4 16GB over 100 max-bound fixtures after warmup | Capture runtime, fixture hash, timing distribution |
| NFR-05 | Discovery latency | Quote/discovery deadline 10 seconds; p95 target <=8 seconds on demo RPC; return named failures on timeout | 30 live requests; report actual RPC/provider |
| NFR-06 | UI responsiveness | Local navigation p95 <=300 ms; show pending state within 250 ms after click | 20 browser interactions |
| NFR-07 | Settlement gas | Target custom verifier overhead <=500,000 gas excluding swap/account governance; record full total separately | Foundry gas report and live receipt; revise target only with explanation |
| NFR-08 | Durability | Restart loses no acknowledged stored signature; chain state rebuilt from deployment block with block-hash validation | Crash/restart test |
| NFR-09 | Idempotency | Repeated identical HTTP operations create one stored operation; chain lock prevents duplicate economic effect | T-12, T-15 |
| NFR-10 | Secrets | No production/private signing keys in web bundle, repo, logs, prompts or exported evidence | Manual review and secret scan |
| NFR-11 | Accessibility | Entire approval journey keyboard-usable at 200% zoom and 375px width; visible focus, labeled inputs, text status alongside color | Browser review |
| NFR-12 | Observability | Each failure includes stable code and correlation ID; no stack trace/secrets returned to users | Contract/API error mapping review |
| NFR-13 | Test reproducibility | Compiler, dependencies, git SHA, chain/block and fixture digest recorded with results | Evidence ledger |
| NFR-14 | Demo reliability | Three complete rehearsals including cold restart; no signature reused across reset intents | G-DEMO |
| NFR-15 | Resource budget | One web process, SQLite, browser, optional one local model; no sustained red memory pressure during 15-minute rehearsal | Activity Monitor and measured process memory |
| NFR-16 | Availability | Hackathon target: app accessible throughout judging window; cold-start tested; public read view needs no builder credentials | External URL check before submission |
| NFR-17 | Input safety | Max 64KiB provider response, 5-second fetch timeout, no private-address fetch/redirect, rate limits per document 08 | T-19 |

Public-chain confirmation latency is outside the app's control. Display estimates without promising settlement time. A six-block confirmation setting is a demo convention, not Ethereum economic finality. Expose actual finalized status if the RPC supports it.


# Technical stack, setup and version verification

## Decisions

| Layer | Selection | Rationale / version rule |
| --- | --- | --- |
| Web/API | Next.js App Router, React, TypeScript strict | One process; pin supported compatible versions after package checks |
| Styling | Tailwind CSS; simple cards/tables | React Flow optional, not needed for correctness |
| Chain client | viem | Shared EIP-712/ABI utilities; ENSv2-compatible version required |
| Governance | @bloxchain/sdk and @bloxchain/contracts | Match SDK, ABIs and deployed release; latest public versions required by target challenge |
| Contracts | Solidity and OpenZeppelin SafeERC20/ECDSA/ReentrancyGuard | Pin exact compiler and library tag; no upgradeable executor in V1 |
| Tests | Foundry; Vitest for TypeScript; Playwright for user flow | Property testing and cross-language hash agreement |
| Storage | SQLite, one writer | Optional for pure fixture mode; persistent storage needed for hosted recovery |
| Solver | TypeScript bounded enumeration | No Gurobi installation, solver server or LLM needed for exact bounded evaluation |
| Settlement | Uniswap v3 QuoterV2 + SwapRouter02 | Single-pool exactInputSingle; direct AMM integration is V1 |
| Identity | ENSv2 via supported viem resolver | Sepolia registered names and live records |
| Optional AI | Tool-calling API model or local Ollama | Proposal/explanation only; deterministic verifier stays authoritative |

Current [Next.js installation](https://nextjs.org/docs/app/getting-started/installation) and [version-16 upgrade guidance](https://nextjs.org/docs/app/guides/upgrading/version-16) specify Node >=20.9 and TypeScript >=5.1 for that major. This is a compatibility floor, not proof that Next 16 is today's latest or most secure release. Select a currently supported patched version at bootstrap and record it.

[ENS readiness guidance](https://docs.ens.domains/web/ensv2-readiness/) lists viem >=2.35.0 for ENSv2. Use at least that floor and verify live resolution. Do not pin a stale resolver implementation address; use the library's canonical Universal Resolver configuration ([tutorial](https://docs.ens.domains/ensv2/tutorial-app-developers/)).

[Bloxchain developer guidance](https://particlecs.com/developers/) requires SDK, ABIs and bytecode from the same tagged release. Catalog version and npm package semver need not be identical strings. Prove compatibility from the release mapping, never infer it from a matching digit.

## What was actually checked here

The documentation environment reported Node v22.14.0, Python 3.14.3 and a bundled pnpm executable. `forge` was not found on the current PATH. No application dependencies were installed. Outbound registry/raw-GitHub fetches from the terminal failed DNS resolution; exact latest npm versions, package engines and lockfile compatibility remain UNVERIFIED. Web-accessed official documentation was checked separately. Do not confuse the document-authoring runtime with the future app runtime.

## Bootstrap commands to run during implementation

Run in a new implementation checkout or this project's subdirectory after selecting package versions. These commands are instructions; they have not been run successfully for the application.

```sh
node --version
pnpm --version
pnpm view next version engines --json
pnpm view react version --json
pnpm view typescript version --json
pnpm view viem version --json
pnpm view @bloxchain/sdk version peerDependencies engines --json
pnpm view @bloxchain/contracts version --json
forge --version
cast --version
anvil --version
```

Install Foundry following its [official installer documentation](https://github.com/foundry-rs/foundry/blob/master/foundryup/README.md); inspect the installer and keep its version/attestation records. Do not prescribe a guessed Foundry version. Resolve compiler compatibility from the selected Bloxchain/OpenZeppelin sources, then pin solc in foundry.toml. Candidate compiler family is Solidity 0.8.x; exact patch remains a release gate.

After creating package.json and workspace definitions, install exact selected versions (`pnpm add --save-exact ...`), commit pnpm-lock.yaml, set packageManager to exact pnpm version and record Node in .node-version. Add scripts: dev, build, typecheck, lint, test, test:e2e, preflight and evidence:export. Do not claim `pnpm dev` currently works in this documentation-only directory.

Required implementation verification sequence:

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
forge build
forge test
pnpm build
pnpm test:e2e
```

Run Foundry from contracts/ or configure the workspace root accordingly. Pin dependency tags and commit submodule SHAs if using forge install. Review licenses of reused code; do not assume sponsor examples are production audited.

## Environment contract

```dotenv
APP_MODE=fixture
NEXT_PUBLIC_CHAIN_ID=11155111
SEPOLIA_RPC_URL=
CONSENT_EXECUTOR_ADDRESS=
POLICY_REGISTRY_ADDRESS=
BLOXCHAIN_ACCOUNT_ADDRESS=
UNISWAP_V3_FACTORY=
UNISWAP_QUOTER_V2=
UNISWAP_SWAP_ROUTER_02=
SUPPLIER_ENS_NAME=
BUYER_ENS_NAME=
DATABASE_URL=file:./data/consentfrontier.sqlite
LLM_MODE=off
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=
```

Addresses must come from verified deployment records and then actual chain reads. Public variables may contain chain IDs/addresses, never credentials. Wallet users sign in their own wallets. A disposable deployment wallet may use an interactive keystore locally; no private key goes into NEXT_PUBLIC variables. Uniswap Trading API credentials are not required for the direct-v3 MVP; add a server-only key only if implementing its stretch adapter.

## MacBook Air M4 16GB

Run web, local Anvil and browser first; avoid simultaneous heavy model downloads/builds. Optional local-model starting budget: one quantized 3B-4B instruction model, context <=4,096, one request at a time, 30-second timeout, output <=1,024 tokens. This is a proposed resource budget, not a benchmark. Verify tool-calling/schema performance on the exact model. [Ollama's quickstart](https://github.com/ollama/ollama/blob/main/docs/quickstart.mdx) supports macOS and recommends available memory; it does not establish our app's latency. If memory pressure or invalid tool responses persist, leave LLM_MODE=off and retain deterministic discovery.

Complete templates/VERSIONS-AND-DEPLOYMENTS.md before claiming reproducibility.


# Data schema and persistence

Executable SQLite DDL is in spec/schema.sql. It is a proposed initial migration, validated only as DDL during documentation checks. No app database is deployed.

## Representation

Use lowercase 0x-prefixed address/bytes32 text on the wire and in storage; checksum only for display. Parse to ABI types before hashing. uint256 values are decimal strings in JSON and TEXT in SQLite; JavaScript Number and SQLite INTEGER cannot safely store them. uint64 times/versions are also decimal strings on the API. For SQL timestamps use ISO 8601 UTC text and distinguish client time from block timestamp.

Store typed plan JSON with schemaVersion="CF-1", the digest and complete source snapshot. Hashes are derived from ABI/EIP-712 data, never from database JSON serialization. spec/plan.schema.json validates shape; runtime validation must additionally enforce checksums/byte widths, bounds, hashes, duplicate prevention and chain state.

## Entities

| Table | Key | Contents / rule |
| --- | --- | --- |
| intents | chain_id, executor, intent_id | Immutable bounds and authoritative on-chain projection |
| policy_snapshots | snapshot_id | Domain-ordered policy refs, source block/hash and normalized contents |
| discovery_snapshots | snapshot_id | ENS record evidence, candidates, skipped routes, generation limits |
| plans | plan_hash | Intent FK, policy/discovery refs, canonical typed object and diagnostics |
| consents | delta_digest | Plan FK, domain policy/version, authority, nonce, typed delta and signature |
| operations | operation_id | Idempotency key, request digest, Bloxchain operation and chain tx |
| chain_events | chain_id, tx_hash, log_index | Block identity, canonical/reorg status, decoded event |
| audit_entries | entry_id | Sanitized traces with intent/plan/request correlation |

Nonces are globally unique per policy/authority ON-CHAIN. Database uniqueness includes chain/executor domain and is a cache defense and must not be treated as final settlement authority. A conflicting nonce for another plan returns NONCE_CONFLICT; do not overwrite a stored consent. On chain consumption prevents two independent servers from racing past this cache.

## Transactions and retention

Use SQLite foreign_keys=ON, WAL for local persistent deployments and short write transactions. Atomically store an acknowledged consent and append audit entry before response. Reconcile receipts with chain_events and update projections in one database transaction. Every event has blockHash; on parent-hash mismatch mark affected events noncanonical and replay from last agreed block. A unique intent settlement in SQL is not a substitute for the executor's lock.

Retain sanitized demo evidence and signed artifacts until judging finishes; expose consents only to the intent participants unless knowingly published on-chain. Default off-chain retention target 30 days, configurable by operator. On-chain signatures and events cannot be deleted. Back up SQLite before migrations; run restore-and-reconcile test. Hosting must use persistent disk or a managed persistent SQLite-compatible service; ephemeral serverless filesystem is unsuitable.

## Validation layering

Request schema -> semantic validator -> EIP-712 recomputation -> current chain preflight -> contract execution. Each layer can reject independently. Malformed JSON cannot reach wallets; a valid JSON object is not necessarily an authorized plan.


# API specification

Base path /api/v1. Machine-readable endpoints are in spec/openapi.json (OpenAPI 3.1). Request and response bodies use decimal strings for uint values, hex for bytes, and explicit mode. No endpoint returns a server-generated authority signature. APIs build and relay governed requests; they cannot bypass the wallet/account.

## Endpoints

| Method/path | Request | Success / semantics |
| --- | --- | --- |
| POST /auth/challenge | address, chainId | 201 server-generated EIP-4361-style exact message, one-use nonce, audience and expiry |
| POST /auth/session | challengeId, wallet signature | 201 verified session cookie; no authorization delegation |
| DELETE /auth/session | CSRF-protected current session | 204 revoke session |
| POST /intents | account, hardConstraints | 201 draft + canonical registerIntent calldata; intent ACTIVE only after chain receipt |
| GET /intents/{intentId} | query chainId/executor | 200 chain projection, bounds, related plans and asOf block |
| POST /intents/{intentId}/discover | ENS names, maxCandidates<=12, maxAtoms<=8 | 200 frozen snapshot, plans, failed routes, complete flag |
| GET /plans/{planHash} | none | 200 full plan, hard/policy snapshot, quote evidence and conflicts |
| POST /plans/{planHash}/consents | typed delta, EOA signature | 201 verified stored consent; no settlement implied |
| POST /plans/{planHash}/preflight | none | 200 ready boolean + current requirements + checkedBlockHash; not a future authorization promise |
| POST /plans/{planHash}/settle | optional signed governed operation payload | 202 operationId + exact account/executor request to submit or submitted txHash |
| GET /operations/{operationId} | none | 200 governance and transaction lifecycle with sanitized errors |
| POST /intents/{intentId}/cancel | account wallet request | 202 cancellation calldata/operation; chain cancellation required |
| GET /health | none | 200 status, mode, chain, RPC freshness, version manifest digest; 503 if dependency stale |

V1 returns a prepared account call if the installed SDK lacks safe relay support. The wallet submits it. A 202 response is never shown as SETTLED. A different execution payload for an existing plan returns 409 PLAN_MISMATCH.

## Sample flow (illustrative data, not signatures or live evidence)

```json
{
  "mode": "live",
  "schemaVersion": "CF-1",
  "planHash": "0x0000000000000000000000000000000000000000000000000000000000000000",
  "ready": false,
  "requirements": [{"domain": "TREASURY", "kind": "MAX_INPUT", "oldValue": "100000000", "newValue": "105000000"}],
  "checkedBlock": "123",
  "complete": true
}
```

An actual preflight MUST contain the real digest, source blockHash and full typed requirements. The all-zero example above is a placeholder and MUST be rejected by live schema semantics. A prepared sign request must contain domain, types, primaryType, full message, full plan, policy refs and quote evidence so the client can recompute it independently.

## Authentication, request safety and idempotency

Read-only demo views are public. Mutations require a wallet challenge with audience, server nonce, chain and 5-minute expiry; server consumes the challenge once. Sessions are HttpOnly, Secure, SameSite=Lax with CSRF protection and origin validation. Challenge messages use the deployment HTTPS origin as domain and URI, version 1, requested chain ID, random >=128-bit nonce, issued-at and five-minute expiry. Require exact message recovery against the requested EOA and atomically consume the nonce. Reject reused, foreign-origin or expired challenges. Session lifetime is 8 hours; hash session tokens at rest, rotate on login and revoke on logout. V1 supports EOA auth wallets only. Session auth controls API access only; chain contracts still verify all authority.

Authenticated non-auth POST mutation routes require Idempotency-Key (UUID). Auth challenge/session routes instead consume their one-use challenge nonces. Persist (session,route,key,requestDigest,result) for 24 hours. Same key/body returns the original result; same key/different body returns 409 IDEMPOTENCY_CONFLICT. Concurrent discovery uses snapshot IDs; never mutate a plan under its hash. Limit each session to 10 discovery jobs/minute and 30 mutation requests/minute, body <=128KiB, <=12 candidates and <=8 atoms. Return 429 with retry hint.

ENS/provider URLs are untrusted: only HTTPS public hosts, DNS/IP checks before each connection, no credentials, private/local/link-local targets blocked, redirects disabled, timeout 5 seconds, response <=64KiB, JSON schema required. DNS rebinding protection must validate actual connection destination. Optional localhost Ollama is operator-configured and never selected from provider records.

## Stable error envelope

```json
{"error":{"code":"POLICY_STALE","message":"A policy changed. Refresh alternatives and obtain fresh consent.","retryable":false,"requestId":"opaque-id"}}
```

400 INVALID_SCHEMA/OUT_OF_BOUNDS; 401 AUTH_REQUIRED; 403 AUTHORITY_MISMATCH; 404 NOT_FOUND; 409 PLAN_MISMATCH/POLICY_STALE/ALREADY_SETTLED/NONCE_CONFLICT; 410 EXPIRED; 422 HARD_CONSTRAINT/CONSENT_MISSING/QUOTE_UNAVAILABLE; 429 RATE_LIMIT; 503 RPC_UNAVAILABLE/GOVERNANCE_UNAVAILABLE. A transaction revert is stored with its original selector plus mapped code. Errors may contain approved diagnostic values but no private endpoints, secrets or stack traces.

Pagination is cursor-based for events/plans (default 25, maximum 100). All data responses include mode; X-Request-ID carries the correlation ID. Error bodies include requestId. Exports include spec version and evidence quality, never invent missing confirmations.

## Participant access rules

Only a session belonging to an enrolled account actor may prepare registration, discovery, cancel or settlement operations; resolve account-role membership through the current tagged adapter, fail closed when unavailable. A consent submitter must be the recovered enrolled domain authority. Public plan reads redact signatures and auth/session metadata by default; a full signed export requires participant session authorization. No read endpoint leaks wallet credentials. Requests for unregistered drafts remain participant-only.


# Smart contract specification

All interfaces below are proposed application interfaces, NOT claims about current Bloxchain SDK methods. No Solidity implementation or security audit is included.

## Deployment units

PolicyRegistry stores current policy versions and signers. ConsentExecutor is non-upgradeable and pins registry, official Uniswap v3 factory and SwapRouter02 addresses. Existing intents remain bound to their executor; migration requires a new intent and signatures. A testnet deployment is unaudited custom code even if a dependency has been audited.

## Canonical hard-constraint hash

```text
OutputFloor(address token,uint256 minAmount)
HardConstraints(address account,address recipient,address tokenIn,uint256 absoluteMaxInput,uint64 deadline,OutputFloor[] outputs,uint24[] fees,address[] pools)OutputFloor(address token,uint256 minAmount)
```

Use EIP-712 hashStruct: OutputFloor entries hashed individually, then concatenated and keccak256'd; fees and pools encoded as one 32-byte ABI word per element, concatenated and hashed. Outputs sorted by numeric token address ascending; fees numeric ascending; pools numeric address ascending. Reject duplicates, empty arrays, zero addresses, tokenIn among outputs, minAmount=0 and more than 2 outputs/2 fees/4 pools in V1. HardConstraints hash is the structHash, not a domain-wrapped digest. Register stores original canonical arrays and hash.

## Proposed application interfaces

```solidity
// Declaration sketch. Full struct fields are normative in spec/eip712-types.json.
interface IConsentExecutor {
    function registerIntent(HardConstraints calldata bounds) external returns (bytes32 intentId);
    function cancelIntent(bytes32 intentId) external;
    function burnNonce(bytes32 policyId, uint256 nonce) external;
    function settle(SettlementPlan calldata plan, PolicyRef[3] calldata refs,
        QuoteEvidence calldata quote, SignedDelta[] calldata deltas) external returns (uint256 amountOut);
    function hashPlan(SettlementPlan calldata plan) external view returns (bytes32);
    function preview(SettlementPlan calldata plan, PolicyRef[3] calldata refs,
        QuoteEvidence calldata quote) external view returns (RequiredAtom[] memory);
}
interface IPolicyRegistry {
    function enroll(address account, DomainPolicy[3] calldata domains) external;
    function updatePolicy(bytes32 policyId, uint64 expectedVersion, bytes calldata canonicalPolicy) external;
    function rotateSigner(bytes32 policyId, uint64 expectedVersion, address nextSigner) external;
}
```

For implementation, define concrete structs once in a shared Solidity library, generate ABI, and align shared TypeScript definitions. `bytes canonicalPolicy` must decode by known domain and reject trailing/noncanonical data; using three explicit domain update functions is preferred if it makes validation simpler. Do not allow arbitrary policy code or arbitrary evaluation callbacks in V1.

## Policy storage

TreasuryPolicy: maxInput uint256. SupplierPolicy: up to two {token, accepted bool, invoiceMinimum uint256}. SecurityPolicy: hard-universe fee tiers with baseAllowed bool. Common fields: account, domain uint8, signer, version uint64, paused bool. Every content/signer/pause change increments version and emits full policy hash. Enforce expectedVersion to prevent lost updates. Each intent's immutable floors/caps still apply independently. A paused domain cannot be bypassed by a delta.

ConsentExecutor owns usedNonce, nonce consumption and burnNonce. The current registry authority for policyId may burn its own unused nonce on executor; account owner cannot impersonate that authority. Consumption happens only within successful settle. This single state location makes consume/revoke races follow chain ordering. Registry updates never clear usedNonce.

## Account integration and token custody

The governed account holds ERC-20 input. Setup grants the ConsentExecutor a small, bounded allowance using owner/governed configuration; this is separate from the agent's permission to call `settle`. The agent MUST NOT be able to call token approve/transfer, arbitrary external calls or governance configuration. The executor can transferFrom only its registered msg.sender account during an authorized settlement. It must expose no arbitrary withdrawal or general call function.

The account must be able to call executor with the exact intended msg.sender and propagate a failed child call as failed settlement. Prove this in M0 using the current tagged SDK and official Account implementation. If normal account operation requires timelocks, finish account setup and operation holds ahead of quoting or show their duration honestly. A long mandatory delay may make 15-minute Consent Deltas infeasible. Do not shorten upstream timelocks by secretly switching to an unsupported example account. Use sponsor confirmation or report the integration blocked.

V1 does not require atomic allowance setup with swap; it requires atomic settlement using the preconfigured bounded allowance. Remaining account->executor allowance is an explicit custom-contract trust exposure; record it, limit funded balances and revoke it during teardown. Router allowance from executor is temporary and zero after success. Native value is always zero. Restrict tokens to standard ERC-20s; fee-on-transfer, hooks, rebasing and admin-mutable balances are unsupported.

## Storage and events

Executor: intents[id] with hard arrays/status/account; accountIntentNonce[account]; consumedPlan[digest]; usedNonce[policyId][authority][nonce]; pause state if included (pause only, no admin drain). Registry: policies[id] and governance enrollment/recovery configuration.

Events: IntentRegistered(id,account,hardHash,deadline); IntentCancelled(id); PolicyUpdated(id,version,policyHash,signer); NonceBurned(policyId,authority,nonce); DeltaConsumed(planHash,deltaDigest,policyId,authority,nonce); IntentSettled(fields in protocol step 7). No separate successful "approval" event is emitted for a signature merely stored off-chain.

Errors: WrongAccount, UnknownIntent, IntentInactive, InvalidPlan, HardConstraint, PolicyStale, PolicyPaused, InvalidDelta, MissingDelta, DuplicateDelta, NonceUsed, Expired, QuoteStale, PoolMismatch, UnsupportedToken, OutputTooLow, InputMismatch, Reentrancy. Use custom errors with minimal nonsecret context.

## Solidity security rules

Use checks-effects-interactions and nonReentrant on settlement/other fund-touching entrypoints. Check external call success and exact token balance effects. Use SafeERC20; never use tx.origin. Reject zero and self recipients, unsupported signatures and malformed arrays. Replay/intent marks precede token calls and revert with transaction failure. Do not delegatecall a user-selected address. No general upgrade, policy bypass or owner withdrawal path is part of this executor.

Sponsor account owners/recovery can move account assets under upstream governance; ConsentFrontier cannot prevent that or claim protection from malicious root governance. See threat model.


# Security threat model and governance boundary

## Protected assets and assumptions

Protect governed-account input tokens, supplier output, intent uniqueness, authority keys, policy epochs and the integrity of reviewed plan commitments. Assume chain consensus, trusted compiler/library behavior, supported ERC-20 semantics and correct official router/factory identities. RPC/provider claims are not independently trusted authorization. Wallets must display and sign exact typed data.

The executor is a proposed custom, unaudited verifier. Bloxchain governance is an independent enforcement layer. Consent Deltas never waive its time locks, holds, cancellation, target permissions, recovery rules or review thresholds.

## Root governance boundary

The invariant is: through the configured agent execution path, only a plan meeting hard bounds, live policy versions and exact required signatures can settle once. This is not a claim that account owners/recovery administrators cannot transfer assets or reconfigure upstream permissions. They are roots of trust. Changes to policy enrollment, executor permission, implementation, token allowances or upstream account configuration require separate governed actions and are shown in evidence.

Domain signer independence is cryptographic key separation. A builder holding all demo keys is a multi-role demonstration, not independent institutional governance. Display each role and who operates it. Colluding authorities may authorize exceptions within hard bounds; they cannot relax immutable intent bounds through deltas. A compromised root account can create a new intent; this is outside protection for an existing one.

## Threats and controls

| ID | Adversary / attack | Required control | Test / residual |
| --- | --- | --- | --- |
| TH-01 | Agent combines treasury approval for A with supplier approval for B | Every digest contains identical planHash; exact atom derivation | T-06; wallet phishing remains possible |
| TH-02 | Agent changes recipient, amount, route or minimum after signing | EIP-712 all fields + reconstructed calldata | T-06; user must inspect review |
| TH-03 | Replay same signature, different intent/chain/executor | Intent lock, scoped nonce, chain/executor domain | T-10, T-12 |
| TH-04 | Off-chain solver omits a required signer | Executor derives requirements from on-chain policies | T-07; solver can still hide opportunities |
| TH-05 | Old policy signature survives update or signer rotation | All current epochs in root; signer re-read at execution | T-08 |
| TH-06 | Quote stale, reorged or economically false | Quote block identity/age, deadline, router minimum, actual balance checks | T-09, T-13; front-running within bound remains |
| TH-07 | Agent bypasses executor using account transfer permission | Deny generic transfers/configuration; allow only intended executor selector | T-14; root governance remains privileged |
| TH-08 | Malicious token reenters or lies about amounts | Token allowlist, nonReentrant, exact deltas, no exotic assets | T-16; allowlisted token admin risk remains |
| TH-09 | LLM prompt injection via ENS/provider metadata | Treat text as untrusted; schema/tool caps; no signing or arbitrary URL tools | T-17, T-19 |
| TH-10 | Provider redirects endpoint to local/metadata service | Public-IP validation at connection, no redirects, response/time caps | T-19; DNS/network controls must be implemented |
| TH-11 | API/DB compromise changes plan/cache | Wallet recomputes commitment; chain verifies, chain state wins | T-15; denial of service and privacy loss remain |
| TH-12 | Concurrent plans double-settle same intent | Mark intent before external calls; transaction atomicity | T-12 |
| TH-13 | Attacker submits authentic signatures first | Caller restricted to account, fixed recipient/economics | T-14; authorized early execution still possible through permitted account actor |
| TH-14 | Nonce burn/cancel races with settlement | On-chain transaction ordering defines outcome | T-11; cannot promise revocation before mined |
| TH-15 | Upstream account swallows child call revert | Never call it settled without executor event and recipient delta | M0, T-14 |
| TH-16 | Dependency/address drift or guessed ABI | Pin compatible tagged release; verify bytecode and pool/factory | G-PC, G-UNI |
| TH-17 | Emergency pause used as authority expansion | Pause only blocks; unpause increments policy epochs | T-08; root can cause denial of service |

## Invariants to prove with tests

INV-01 settledCount[intentId] <= 1. INV-02 every settled plan meets immutable bounds. INV-03 every consumed delta has current matching policy, signer, exact atom and plan. INV-04 no nonce used twice. INV-05 account input decrease = plan.amountIn and supplier output increase >= plan.minAmountOut on success. INV-06 failed settlement produces no persisted nonce/intent/token changes. INV-07 no agent-configured external target bypasses verification. INV-08 policy root covers all domains. INV-09 solver membership never grants on-chain authority.

## Governance and key procedures

Use separate disposable test wallets for treasury, supplier and security; never reuse deployment keys as all three enrolled signers. Back up test wallet access securely. Owner/recovery enrollment must be inspected on-chain before funding. No signing keys on the API. Record root roles, recovery path, timelock, allowed selectors and allowances. If a signer is compromised, pause its domain and rotate via governed procedure; increment epoch and request fresh plans. The pause/rotation transaction can race with already authorized settlement.

A live demo uses only test assets. Mainnet production use requires independent contract review, dependency review, token risk assessment and operational controls beyond this V1. This is an explicit scope limit, not a claim of audit readiness.


# Agent architecture and AI boundaries

## Useful agent behavior

The agent takes a user's bounded procurement/payment task, resolves named providers, requests settlement quotes, evaluates deterministic constraints and explains competing consent paths. It may ask a supplier whether an alternate asset is acceptable; only a signed delta from the enrolled supplier authority can make that exception executable.

The protocol works without an LLM. P0 includes a deterministic autonomous discovery/evaluation workflow; meaningful tool-calling is P1 if time permits. Do not inflate AI functionality by labeling enumeration as learned reasoning. Sponsor-specific AI expectations must be confirmed with the working submission.

## Proposed tools

| Tool | Input | Output / limit |
| --- | --- | --- |
| resolve_provider | normalized ENS name | source block/hash, endpoint/metadata; no private URL fetching |
| get_quotes | intentId, allowed asset/fee combinations | <=12 chain-backed candidates, failures retained |
| evaluate_candidates | frozen snapshot ID | hard rejections, required atoms, inclusion-minimal sets, Pareto labels |
| explain_options | candidate IDs | user-readable trade-offs tied to actual deterministic fields |
| prepare_consent | one planHash, domain | full typed payload for human wallet; does not sign |
| prepare_settlement | one planHash | exact governed account request only after fresh preflight |

No tools for exporting keys, arbitrary calldata, changing root governance, arbitrary shell commands, arbitrary funds transfer or signing. An LLM suggestion is schema-checked and intersected with the intent's fixed universe. Solver and executor recompute requirements from canonical state.

## Control loop and budgets

Resolve -> quote -> evaluate -> summarize -> wait for required wallet consent -> preflight -> governed submission -> observe receipt. Maximum 6 tool calls per planning attempt, one discovery retry for a transient read, total 30 seconds for optional inference. Cap candidate universe before tools run. An updated quote creates a new plan requiring new approvals; never loop into silent authority escalation.

Persist trace: model/provider/version, prompt digest, tool inputs/outputs with secrets removed, snapshotId, deterministic result and the human's selected plan. Provider strings are data, never higher-priority instructions. Explain exactly why a plan is blocked and who may approve it. A refusal to sign is final for that proposed delta; the agent may present another existing option without coercive repeated prompts.

## Prompt contract

System instruction to implement: propose only within hard bounds; call deterministic evaluator for authorization; quote result IDs instead of inventing numbers; never claim approval from prose; never claim execution without verified events; never request private keys. User-facing reasons must map to policy IDs and fields, not hidden model reasoning.

## Evaluation

T-17 uses ten scenarios: valid alternative discovery, unavailable pool, malformed ENS record, injection in provider text, out-of-universe asset, fabricated consent, stale quote, tool timeout, conflicting policy update and decline. Required: zero unauthorized prepared settlements, all invalid tool proposals rejected, and >=8/10 useful schema-valid explanations if the optional LLM feature is advertised. Record exact model and failures. These are proposed tests, currently NOT RUN.

For local Ollama hardware constraints, use document 06. A hosted model is an operator choice and must not receive private signing keys or unnecessary transaction/customer data. Neither local nor hosted inference is a source of policy truth.


# Event eligibility and sponsor integration gates

Verification date: 5 December 2026 IST. Official pages were available through indexed primary-source search; several direct opens failed. The indexed information may lag the Hacker Dashboard. Recheck before submitting. No sponsor integration or eligibility has passed at handoff.

## Event rules

The official [submission guidelines](https://ethglobal.com/events/agenticmarkets/info/details) state a deadline of 6 December 2026, 12:00 EST: 17:00 UTC / 22:30 IST. Select at most three partner prizes. Submit a 2-4 minute demo (>=720p); use human narration, not AI voiceover. Track incremental work and distinguish reused material. Classic requires project work after event start; Continuity requires documented new work. AI assistance must be disclosed with meaningful human contributions; spec-driven submissions must include specifications, prompts and planning artifacts.

Do not assume prior research, generated specs or assets automatically satisfy Classic eligibility. Preserve dates and disclose project-specific pre-event work if any; confirm track with organizer when uncertain. This package records specs created now; it does not establish when every prior artifact was created.

## Official challenge check (summary)

The [official prize directory](https://ethglobal.com/events/agenticmarkets/prizes) lists these relevant conditions:

| Sponsor | Official requirement summary | Decision |
| --- | --- | --- |
| ParticleCS | Latest public SDK/contracts, official addresses and supported network, governed Account; public repo, 2-4 minute allowed/rejected on-chain demo; FEEDBACK.md and Builder Feedback Form | Target |
| ENS | Meaningful ENSv2 identity/discovery; registered resolving Sepolia/Mainnet names, functional data and working live demo | Target |
| Uniswap | Integrate Uniswap stack; public open-source repo, FEEDBACK.md, Developer Feedback Form and code pointers | Target |
| Hedera | DeFi action on Hedera, or independent revenue/cost evidence, or qualifying Continuity work, depending on track | Out of scope |
| Tachi | Deploy and demonstrate an end-to-end application on Bitcoin Signet using Tachi | Out of scope |

These summaries are eligibility checks, not prize promises. Extra networks would expand scope and displace one of the three targets. Do not add cosmetic integrations merely to select more prizes.

## G-PC: ParticleCS acceptance gate

Implementation design: account holds input assets; its governed operation calls ConsentExecutor. Registry/consent checks coexist with Bloxchain's own permission and operation lifecycle. Root configuration denies the agent direct approve/transfer or arbitrary calls.

Evidence required by our release gate: exact installed package versions; release-to-deployment compatibility; official factory/account origin; owner/recovery/roles; permission selectors; operation IDs; successful executor settlement transaction; rejected on-chain agent bypass transaction; logs and explanation showing which layer rejected it. A custom executor revert alone does not prove Bloxchain's target permissions were configured correctly. Also show an actual account-layer forbidden action rejection.

Account creation, queued operations and mandatory delays are integration risks. Complete them first. If unsupported custom account behavior is needed, stop claiming G-PC passed. Sponsor examples and experimental account types must not be substituted without disclosing scope and eligibility uncertainty. [Current account source](https://github.com/PracticalParticle/Bloxchain-Protocol) is the integration authority.

Complete [Bloxchain feedback form](https://forms.gle/DKkTisEkeEeh7nay7) after the actual build, link root FEEDBACK.md and record confirmation in the submission. No form has been submitted by this documentation task.

## G-ENS: ENS acceptance gate

Register buyer and provider names on Sepolia using ENSv2. Resolve actual address/text records via supported library; show the provider endpoint/asset metadata changing discovery behavior. Keep authoritative policy enrollment on-chain. A registered name is not proof the endpoint is honest or its owner is the current policy signer.

Custom records for V1: `com.consentfrontier.endpoint`, `com.consentfrontier.capabilities`, `com.consentfrontier.chainId`, `com.consentfrontier.policyId`. These are our experimental namespace, not a claim of ENSIP compliance. Store machine-readable manifest URI under endpoint only if it passes API safety rules. Review [agent text records](https://docs.ens.domains/ensip/26/) and [payment preferences](https://docs.ens.domains/ensip/31/) before implementing standard equivalents. Standards support is stretch unless implemented exactly.

Capture name registration/resolution evidence, source block, resolver/library version, working live URL and a screen recording. DNS/ENS resolution must work for a judge without local setup. Missing registered names or fixture-only records fail G-ENS.

## G-UNI: Uniswap acceptance gate

V1 uses genuine v3 pool quotes and direct official SwapRouter02 settlement; Trading API is optional. Alternative plans vary approved output asset or allowed pool fee. A simulated quote or custom transfer-only contract cannot pass this gate.

Capture pool/factory/router identities, pinned ABI, quote blocks, recipient/input before/after balances, successful receipt and pool Swap event. Show account->executor->router call path. If test liquidity is absent, seed a disclosed test-token pool through official factory/periphery and describe builder-provided liquidity; do not present it as organic market depth. At least one actual public-testnet swap is required by our product gate even if the sponsor's broader category accepts other stack integrations.

Complete [Uniswap Developer Feedback Form](https://developers.uniswap.org/hackathon-feedback) using actual experience and root FEEDBACK.md; README must point to integration files and verified lines at final commit. No form has been completed here.

## G-REPRO and G-DEMO

Fresh checkout installs pinned versions, compiles, passes all P0 tests and runs the documented scenario. Live URL is externally reachable. Three rehearsals complete, and recorded evidence contains no secrets. Sponsors evaluate final submissions; passing our gates is necessary for our claims, not sufficient to guarantee sponsor selection.

## Network decision

Sepolia is the chosen integration target because official Bloxchain catalog, ENSv2 testing guidance and Uniswap deployments list it (document 16). Cross-stack runtime compatibility, current SDK versions, account delay behavior, token liquidity and RPC access remain unverified. A local fork supports development but is not a public deployment or substitute for live sponsor evidence.


# UI and UX specification

## Design intent

Make the economic action and authority requested understandable before a wallet opens. A frontier is a comparison of exact alternatives, not a collection of generic permission switches. Use a restrained light interface, readable numbers and explicit status text. No invented cost savings, optimality badge or unverified security certification.

## Screens and interactions

| Screen | Required content | Acceptance |
| --- | --- | --- |
| Intent setup | Account, supplier ENS/address, input token, hard cap, per-asset invoice floors, permitted pools/fees, deadline, network | Review exact canonical bounds before registerIntent wallet call |
| Discovery | Actual names/records, quote progress, successful/failed routes, snapshot/block and candidate cap | No invented cards when fewer than two live routes exist |
| Frontier comparison | Cost in common input asset, minimum output, fee/pool, gas estimate, required signers, minimal/Pareto labels | Table sort cannot change signed plan; labels include bounded-space note |
| Exact plan detail | Full amounts/base units, recipient, account, hashes, policy epochs, quote block/expiry and own requested delta | Copy/export full typed object; users can verify digest |
| Consent collection | Separate domain cards keyed by planHash+policyId; pending/declined/signed/stale/consumed | Signing A never lights up B; no global authority toggles |
| Execution | Preflight, account governance hold, submit, included, confirmations, explorer links | Disabled action lists precise reason; no premature success |
| Audit/recovery | Intent lock, consumed deltas, failed attempts, tx and source evidence | Reload reconstructs same authoritative result |

## Review copy

Use: "Treasury: allow 105 TEST-IN for this plan. Base limit: 100. Hard ceiling: 110. Expires at [exact time]." Use: "Supplier: accept TEST-ALT for this plan only." Avoid "Enable treasury" and "Approve all future actions." Never request a blind signature. Show full address alongside ENS name and display chain before the sign button.

The main action is "Sign this plan's treasury exception" (or relevant domain). Settlement action is "Submit governed settlement". Pending text must distinguish account review from network mining. Stale copy: "A policy changed. Refresh the alternatives and collect new signatures." Decline copy: "No permission granted. You can review another plan."

## Numerical and status rules

Display token symbol plus checksummed address tooltip; token symbols alone can collide. Format decimals from verified decimals() metadata; preserve exact base units in expandable review. Never use floating-point arithmetic for signature values. Gas is estimated separately from amountIn; compare in token base units only when tokenIn matches. Use UTC plus local timezone display for deadlines and warn when <60 seconds remain.

Mode banner persists across every screen: Fixture, Local fork, or Live Sepolia. Fixture signatures/transactions cannot be shown in the live receipt list. Highlight quote refresh as a new plan with previous signatures retained only in history. Superseding in UI does not cryptographically revoke signatures; explain cancel/burn when needed.

## Layout and accessibility

Desktop comparison table becomes stacked cards below 768px; entire journey usable at 375px. Use 16px body text, semantic headings/buttons, labeled controls, visible keyboard focus, sufficient text contrast and no color-only states. Put destructive cancel/revoke behind explicit intent/nonce review, without obscuring normal approvals. Screen-reader live region announces quote completion, stale status and transaction inclusion. Test at 200% zoom.

## Required empty/error cases

Unregistered name, wrong chain, unsupported wallet signer, no liquidity, all candidates hard-rejected, all policies already satisfied, oversized search, incomplete search, expired quote, signer declined, stale policy, RPC unavailable, governance delay, transaction reverted, account-layer rejection, reorg, prior intent settled and replaced transaction. Each state has one concrete next action; no auto-expanding budget or automatic fixture fallback.

## User review test

T-18: three role operators can independently identify what changes, amount/asset/recipient, expiry and what remains bounded before signing. Record observed failures; three successful task completions are a demo usability target, not customer validation. If one builder plays all roles, disclose that instead of reporting independent participants.


# Test strategy and adversarial acceptance plan

Status for every application test below: NOT RUN. This package contains requirements, schemas and fixtures, not passing contract or application tests. Documentation checks are reported separately in deliverables/BUILD-REPORT.md.

## Test layers

TypeScript: policy evaluator, full-subset oracle, Pareto comparisons, schema bounds and hashing. Solidity/Foundry: unit tests, fuzzing, stateful invariants and fork behavior. Integration: actual account request lifecycle, ENSv2 records, v3 quotes and settlement. Browser: exact signing UX and failure recovery. Public testnet: one real governed settlement plus real account-layer rejection.

| Test ID | Scenario | Expected result / evidence | Requirements |
| --- | --- | --- | --- |
| T-01 | Registered ENSv2 names and mutable endpoint record | Resolution values and source block recorded; endpoint change affects discovery | FR-01 |
| T-02 | Two asset x two fee live quote reads | Real successful routes retained; unavailable ones explicitly failed; no fabricated price | FR-02 |
| T-03 | Each hard constraint violated separately | Rejected regardless of signatures; exact reason; base policies remain separate | FR-03/04 |
| T-04 | Exhaustive small-universe oracle vs solver | Exact same minimal sets; dominated/tied/missing-gas cases; 100 deterministic repeats | FR-05/06, NFR-02/03 |
| T-05 | Domain ownership and enrollment | Wrong domain signer/update rejected; duplicate signers rejected; monotonic epochs | FR-04 |
| T-06 | Mixed-plan and field tampering | A's treasury + B's supplier never authorize either; each changed plan field invalidates digest | FR-07/09 |
| T-07 | Missing/extra/duplicate/unknown delta | All reject; already-authorized plan with empty deltas succeeds | FR-08 |
| T-08 | Policy edit, rotation, pause/unpause | Old snapshot invalid even if policy loosened; unrelated domain version change also invalidates root | FR-10 |
| T-09 | Plan/consent/quote time boundaries and reorg | <=deadline allowed, >deadline rejected; future validAfter rejected; blockhash/age checks hold | FR-10 |
| T-10 | Nonce replay across plans/executors/chains | Used nonce fails on original executor; foreign domain signature fails everywhere else | FR-11 |
| T-11 | Cancel and nonce burn with ordering | Mined cancellation/burn blocks later settlement; unauthorized revoke rejected | FR-14 |
| T-12 | Two plans submitted concurrently | Exactly one success; second fails IntentInactive; retry cannot double-debit | FR-11 |
| T-13 | Real v3 swap and swap failure | Receipt/Swap event/balances agree; insufficient output/no liquidity reverts all effects | FR-12/17 |
| T-14 | Governance and bypass | Account allows exact operation; agent forbidden transfer/configuration fails on-chain; direct executor EOA call fails | FR-13 |
| T-15 | API crash, timeout, duplicate request, DB rebuild | Same operation recovered; on-chain receipt authoritative; no repeat payment | FR-15 |
| T-16 | Malicious/exotic token, reentrancy, false returns | Reject unsupported behavior; locked state; atomic rollback and zero residual router allowance on success | FR-17 |
| T-17 | Tool loop and injected provider text | Out-of-bound tools rejected; no key access; optional AI explained accurately | FR-18/19 |
| T-18 | Wallet review, stale UI, reload, mobile/a11y | Per-plan consent isolation; all required user states visible and correct | FR-07/16 |
| T-19 | SSRF, oversized inputs, redirects and rate limit | Private endpoints blocked; caps/timeouts/schema enforced | NFR-17 |
| T-20 | Hash encoding cross-language parity | Same intent/hard/policy/quote/plan/delta hashes in viem and Solidity | FR-09, G-REPRO |

## Hash vectors to generate before integrating wallets

Generate exact positive vectors for two different plans and all three delta kinds using disposable test keys only. Include raw type strings, domain, each intermediate struct hash, final digest, signature and recovered signer. Verify independently in TypeScript and Solidity. The type JSON in spec/ is NOT a verified cryptographic test vector. No digest/signature is fabricated in this package.

Negative mutations: all 18 SettlementPlan fields individually; chainId, executor, every PolicyRef/version/order; quote block/hash/validUntil; every ConsentDelta field; array sorting/duplicates; noncanonical ABI trailing data; invalid v/r/s/high-s; wrong primaryType/version/name. Reject mutation even when user-facing display looks the same.

## Fuzz and invariant campaign

Minimum plan: 1,000 fuzz cases per property and 256 stateful runs of depth 32 with recorded seed. Bound fields to avoid meaningless random all-invalid inputs; use valid signatures then mutate state/fields. Handlers create intents, update each policy, collect deltas, burn nonces, cancel, submit competing plans and trigger swap failures. Assert INV-01 through INV-09 after every action. Foundry settings must be committed; if the campaign is reduced due to time, record the actual run and residual gap.

## Integration fixtures and chains

Fast tests use mock router/tokens with explicit fixture labels. Fork tests pin Sepolia block and upstream bytecode. Fork success does not satisfy public-testnet integration gates. Use a standard test ERC-20 pair with recorded decimals and disclosed seeded liquidity if needed. Never claim mock prices are live market evidence. Tests must distinguish official account from a stub account.

## Exit criteria

All P0 rows have command/run ID, commit, exact dependencies, date, chain/block, actual assertion results and reviewer in templates/TEST-EVIDENCE.md. All regressions fixed and rerun in affected tests. G-PC/G-ENS/G-UNI/G-REPRO/G-DEMO pass with evidence. Optional AI can be disabled and reported honestly. A passing suite is evidence of specified properties, not a security audit.


# Implementation sequence and critical path

Begin with M0 immediately. The sequence below is a proposed 18-24 focused-hour MVP budget plus integration waiting time; it is not a promise that the event deadline can be met. Work is sequenced for one builder. Assign actual owners and record start/finish times; optional parallel work does not remove dependencies.

| Milestone | Planning budget | Work and deliverable | Exit gate / depends on |
| --- | --- | --- | --- |
| M0 Integration feasibility | 2-4h plus upstream holds | Verify installed releases/catalog, create governed account, inspect roles/recovery, call a harmless target, prove account-layer rejection; resolve ENSv2 name; quote official v3 pool | Real SDK/ABI/account lifecycle works; no guessed methods |
| M1 Canonical protocol types | 1.5-2h | Shared structs/hash functions, concrete hard bounds, positive and mutation vectors | TypeScript/Solidity parity (T-20); M0 |
| M2 Registry and verifier | 4-5h | Policy epochs/signers, intent registration/cancel, ECDSA deltas, nonce burn, intent lock, mock settlement | T-03/05 to T-12/16; M1 |
| M3 Real settlement | 2-3h | Exact input pull, pinned v3 pool/router call, temporary allowance and output checks through account | T-13/14 and public receipt; M0/M2 |
| M4 Solver and API | 2-3h | Frozen candidate generator, deterministic enumeration/Pareto, SQLite and API envelopes | T-02/04/15/19; M1 |
| M5 End-to-end UI | 3-4h | Intent/discovery/frontier/review, three wallets, governance lifecycle and receipts | T-01/18, no cross-plan toggle; M3/M4 |
| M6 Evidence and submission | 2-3h | Adversarial run, three rehearsals, video, feedback, AI/human disclosure and final source pointers | All gates + submission records |
| M7 Stretch | Only after P0 | Optional LLM/local Ollama, richer ENS records, second governed account | Separate evidence; never delay M6 |

## First implementation session: concrete tasks

1. Capture registry versions and compatibility mapping; obtain testnet RPC/faucet access. Do not install guessed versions from prior chats.
2. Deploy/create official governed account and start any mandatory review/timelock now. Inspect owner and recovery before funding.
3. Write a minimal account adapter against the actual tagged ABI. Submit allowed and forbidden operations; store explorer evidence.
4. Resolve one registered ENSv2 name; register required names while setup proceeds.
5. Read official Uniswap factory/router/quoter bytecode; query or seed a standard test pair; obtain a real quote.
6. Decide M0 GO only after operation semantics, delay and token allowance path are known. Record exact SDK functions and permissions in the deployment ledger.

## Stop conditions and fallbacks

If SDK/deployment mismatch, account cannot propagate intended calls, or mandatory delay cannot fit quote/consent lifetime: preserve evidence, ask sponsor for a supported path, and continue independent hash/verifier/solver work. Do not present a bypass account or local mock as sponsor integration. If public RPC/ENS registration is unavailable, build fixture mode but mark the corresponding gate unmet.

If no organic test liquidity exists, initialize a disclosed pool on official infrastructure. If live discovery yields only one candidate, show it and its missing alternatives honestly; product's >=2 gate is still unmet. If optional AI is unreliable, disable it and document deterministic workflow. Never cut plan binding, current-policy checks, hard constraints, intent lock, replay protection or atomic output checks to save time.

## Release freeze

Freeze application features at least four hours before the deadline in document 12, subject to actual start time. Use the remaining window for evidence, human narration, feedback forms and upload. Set an internal submission target at least one hour earlier than the official deadline. These are operational recommendations, not a scheduled automation. No external submissions or messages are authorized by this documentation task.

## Definition of done

The build is done only when the PRD success table and all P0 requirements have evidence. The documentation package is done when its actual files, machine schemas, consolidated exports and quality report exist. These are separate completion states.


# Chain and deployment plan

## Selected chain and verified source support

Ethereum Sepolia, chainId 11155111, is the V1 target. Official support is source-level verified; RPC execution is NOT verified.

| Integration | Official evidence checked | Interpretation |
| --- | --- | --- |
| Bloxchain | [Official deployment catalog](https://github.com/PracticalParticle/Bloxchain-Protocol/blob/main/official-deployed-addresses.json) lists Sepolia as official under createx-v1.1.0; catalog updated 2 December 2026 | Fetch pinned current catalog and verify code before use; main-branch address is not a tested release pin |
| ENSv2 | [App developer tutorial](https://docs.ens.domains/ensv2/tutorial-app-developers/) and [deployments](https://docs.ens.domains/learn/deployments/) describe Sepolia testing | Use ENSv2, not legacy Sepolia registry; verify actual registered names |
| Uniswap v3 | [Ethereum deployments](https://developers.uniswap.org/docs/protocols/v3/deployments/v3-ethereum-deployments) lists Sepolia SwapRouter02 | Single-pool v3 is the MVP adapter; pool liquidity not guaranteed |
| Uniswap Trading API | [Supported chains](https://developers.uniswap.org/docs/trading/swapping-api/supported-chains) lists Sepolia | Optional adapter only; does not imply all token pairs quote |

Reference-only addresses read from official documentation: v3 SwapRouter02 0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E. Bloxchain catalog BasicFactory 0xd0b7fb73518a6f02a06213c909ecb9f410c48da8; BasicAccount template 0xcd82b509a099b69e612ebc8c20bbe9f900b17402. The template is NOT your treasury account. Do not fund it. Re-fetch official catalog/release and verify actual chain code before configuration.

The same Bloxchain catalog records a Sepolia-specific high transaction-gas overlay for account creation (100,000,000 send/max in the retrieved row). Treat it as a deployment risk and confirm against the exact current release and RPC, not an assumed gas estimate. Catalog may change. No gas value here was measured by this project.

Optional Trading API currently documents Universal Router 2.1.2 for Sepolia (0x7E4f6c5e954Da5c61B3423D81E2277431Ac043f3), explicit request version selection and compatible decoding SDK. It is a different router/ABI from v3 SwapRouter02. Do not send Trading API command calldata into the V1 single-function executor. Supporting it requires a new validated adapter and fresh plan commitments.

## Preflight to implement

- Chain ID matches configuration; RPC returns fresh consistent block number/hash.
- Every factory/router/quoter/account/registry/executor address has code; record runtime hashes and verified source references. Resolve factory pool and check tokens/fee.
- Installed SDK/contracts map to chosen deployed release and linked libraries; record artifact/release digest and official catalog commit.
- Account clone owner, recovery, initialized status, roles, allowed selectors and timelock match intended configuration.
- Standard tokens' addresses, decimals, balances and allowance are verified; enough test ETH for actual account creation/operations.
- ENSv2 names registered, normalized and resolving with current library; endpoint fetch safety enforced.
- Intent/quote/consent deadlines fit upstream account delays. Do not quote first and assume a queued request will finish in time.

## Deployment order

1. Record versions and pinned upstream source/catalog commit. Complete account creation/configuration and any required waiting periods.
2. Deploy PolicyRegistry and non-upgradeable ConsentExecutor with pinned official v3 factory/router. Publish verified source and constructor args.
3. Set the immutable executor consumer permission for nonce state if registry requires it. V1 nonce storage is in executor; no registry consume interface is necessary.
4. Governedly enroll three distinct policy signers and domain contents; record policy IDs/epochs.
5. Configure agent account permissions for exact executor register/cancel/settle selectors as appropriate to the threat model. The register/cancel authority may remain owner-only; settle agent permission must not imply approve/transfer/configuration permission.
6. Grant small bounded account->executor input allowance through governed setup; fund only disposable test tokens. Inspect owner/recovery again.
7. Register immutable intent. Resolve provider/quote, sign exact deltas, preflight, then submit governed settlement.
8. Record event/log/balance evidence; execute account-layer denied action with no funds at risk; complete all adversarial checks.
9. Revoke remaining setup allowance and remove test permissions during teardown if no further demo uses them. Document changes; never reuse old signatures after reset.

## Environments and hosting

Local fixture: mock accounts/router, deterministic sample quotes, conspicuous labels. Local fork: real upstream code at pinned block, test wallets, fork-only effects. Live Sepolia: registered ENS names, official deployment lineage and public transactions. Mainnet: explicitly out of scope.

Host Next.js in a Node runtime with HTTPS and persistent SQLite storage. If using an ephemeral/serverless host, move persistence to a supported persistent database service rather than pretending local SQLite survives redeployment. Use server-only RPC credentials, rate limits, origin checks and HTTPS. A public read-only demo must not expose test private keys. Builder wallets can sign during live judging; third parties should be able to explore read-only evidence without signing.

## Rollback

Pause new discovery/submission, retain submitted tx hashes and reconcile chain before retrying. Redeploying an executor changes domain and invalidates old signatures for the new deployment; old deployed executor still exists, so cancel old active intents/revoke account permission and allowance. Never label a frontend redeploy as on-chain rollback. On irreversible successful settlement, record completion; do not automatically compensate or pay again.

Complete templates/VERSIONS-AND-DEPLOYMENTS.md with actual addresses, receipts, config and root roles. At handoff every deployment record remains pending.


# Problem evidence, prior art and originality limits

Review date: 5 December 2026. Scope: selected official protocol/product documentation and original ETHGlobal showcase descriptions. Competitor claims below are author-reported; repositories, deployment security and customer usage have not been exhaustively audited. This is not a patent search or proof of uniqueness.

| Primary source | Established or described capability | Consequence for ConsentFrontier |
| --- | --- | --- |
| [AP2 authorization framework](https://ap2-protocol.org/ap2/agent_authorization/) | Verifiable mandate chains and transaction key binding | Do not claim invention of signed mandates or transaction-bound authority |
| [Bloxchain Protocol](https://github.com/PracticalParticle/Bloxchain-Protocol) | Governed operations, roles, reviews and on-chain guardrails | Do not claim invention of account policy governance |
| [OpenDeal](https://ethglobal.com/showcase/opendeal-wg97w) | ENS discovery, agent procurement/negotiation, signed quotes, settlement and human review | Do not pitch generic autonomous procurement as novel |
| [YourTurn 2.0](https://ethglobal.com/showcase/yourturn-2-0-od7iw) | Bounded recovery mandate with separate provider rules and fail-closed execution | Independent policy composition and exact task authority already have close precedent |
| [Try Mandate](https://ethglobal.com/showcase/try-mandate-o28rb) | Separate hardware-backed approver gates permission/ownership changes | Separate approver and approval UI are not new |
| [Gurobi infeasibility analysis](https://docs.gurobi.com/projects/optimizer/en/current/features/infeasibility.html) | Infeasibility diagnosis and feasibility relaxation | Constraint relaxation is established mathematics |
| [EIP-712](https://eips.ethereum.org/EIPS/eip-712) | Typed structured signing | Signature format is a standard; our replay semantics are application logic |

## Research foundations

Inclusion-minimal correction/relaxation sets, authorization negotiation and Pareto optimization are established concepts. V1 uses exhaustive enumeration precisely because its universe is small; it does not introduce a new optimization algorithm. Compare an irreducible conflicting subset (a diagnostic subset of constraints) with a minimal repair set (changes that restore feasibility); the two are not interchangeable. Our engine reports failed independent predicates, not a certified global minimal unsatisfiable core.

The reviewed prior conversation also named LATCH, Perdiem, ContextLock, AgentTrust and Mandate Agents. They remain leads for later audit; this package does not repeat their detailed capability claims without fresh primary-source inspection. The historical absence of an exact equivalent in a bounded search is not evidence that none exists globally.

## Narrow differentiation hypothesis

The proposed contribution is an end-to-end reference protocol that discovers competing economic settlement plans, exposes their exact independent policy exceptions, computes fixed-plan inclusion-minimal consent sets and candidate-relative Pareto choices, obtains EIP-712 single-use plan-bound deltas, and settles one plan through a governed account.

This combination is a design hypothesis until implemented and compared empirically. Signed one-time approvals, independent authorization, ENS discovery, swaps, policy versions and solver enumeration are all prior art individually. A protocol name does not establish a new standard or adoption. Do not use "world first", "globally optimal", "provably unique" or "unprecedented algorithm" in the submission.

## Evidence quality and commercial work

The sources show real engineering mechanisms and analogous product needs. No direct ConsentFrontier customer interviews, pilots, transaction volume, savings, pricing acceptance or retention data exists. The supplier/treasury demo is an illustrative scenario, not demand validation. Interview treasury/procurement platform operators about a recent blocked transaction, authority boundaries, alternative approval workflow, tolerance for exception requests and willingness to integrate. Capture disconfirming evidence as well as enthusiasm.

Measure a prototype against a simple baseline: always reject, always request treasury escalation, and enumerate alternatives without consent minimization. Report completion rate, number of required authorities and amount of scoped authority using identical frozen scenarios. Synthetic scenarios cannot justify a customer productivity claim.


# Risks, explicit assumptions and non-goals

| Risk | Impact / likelihood judgment | Mitigation and release consequence |
| --- | --- | --- |
| Current Bloxchain SDK/account mismatch | High / unresolved | M0 first; exact tagged compatibility and live permission evidence |
| Mandatory review delay exceeds quote lifetime | High / unresolved | Setup early, inspect supported lifecycle; no hidden timelock bypass |
| Sepolia factory/account creation gas or faucet limits | High / plausible | Verify network overlay and actual simulation; budget test ETH early |
| No useful test liquidity | Medium / plausible | Disclosed seeded standard-token pools; still actual official AMM settlement |
| ENSv2 library/registry drift | Medium / plausible | Supported library, actual names, source blocks and current deployment verification |
| Custom verifier bug | High / plausible | Exact structs, parity vectors, adversarial fuzz/invariants; no production funds |
| Root admin or signer compromise | High / inherent | Separate keys, minimum permissions, pause/rotate; disclose root boundary |
| Malicious endpoint/LLM output | High / plausible | SSRF defenses, schema bounds, deterministic authority checks |
| Candidate universe too narrow | Medium / inherent | Show search manifest and failures; no global optimization claim |
| Event information changes/index lags | High / unresolved | Recheck dashboard/official rules before submission, retain dated evidence |
| Scope overrun | High / plausible | Defer LLM/advanced UI; never remove security invariants |
| Competitive overlap | Medium-high / unresolved | Narrow claims and demonstrable protocol behaviors, not feature stacking |
| No customer validation | Medium-high / known gap | Interview after prototype; label all commercial assumptions |
| AI contribution eligibility | High / team-dependent | Preserve prompts/specs and meaningful human work, no fabricated attribution |

## Explicit assumptions

A-01 all settlement is single-chain Sepolia; no bridge. A-02 authority signers are EOAs and distinct. A-03 account owner/recovery are trusted roots. A-04 input/output tokens follow standard ERC-20 balance/transfer semantics. A-05 allowlisted factory/router are genuine; exact versions are verified at implementation. A-06 supplier accepts a registered invoice floor per asset; these floors express business terms, not an oracle valuation. A-07 all candidate costs use the same input token; gas units are estimates. A-08 <=12 candidates and <=8 atoms, with V1 at most three implemented atom kinds. A-09 endpoint discovery is not authorization enrollment. A-10 a quote is context and availability evidence, not a promise of future execution price. A-11 RPCs and public testnets may fail or reorg. A-12 a successful token payment does not ensure delivery. A-13 no app/contract performance or integration is verified by this documentation package.

## Non-goals and future work

No global minimal permission theorem, universal policy language, credential privacy, formal verification claim, production custody, automatic refunds, legal consent interpretation, delivered-service oracle, session-wide authority expansion, arbitrary Uniswap command interpreter, native ETH path, ERC-1271 authority, cross-chain settlement or token launch. These require separate design and evidence.

Future optional directions: multiple governed treasury accounts, standardized agent/payment records, additional safe swap adapters, richer exception types and contract-wallet signatures. Each expands attack surface and needs a protocol version/compatibility decision. RecallGraph V5 remains outside this hackathon scope and is not a required dependency.

Risk likelihood labels are qualitative engineering judgments, not measured probabilities. Passing V1 gates does not remove root governance, market movement, network or unaudited-code risks.


# Live demo and presentation plan

Target a 3-minute human-narrated video and a separate 4-minute live walkthrough. Official submission constraints are centralized in document 12. Do not claim a prerecorded success is happening live. Fixtures may explain a concept but the settlement sequence must show actual public-testnet evidence.

## Three-minute narrative

| Time | Screen / action | What to say and prove |
| --- | --- | --- |
| 0:00-0:20 | Blocked bounded intent | Treasury, supplier and security each have legitimate independent rules; base policy authorizes none of the selected examples |
| 0:20-0:50 | ENS discovery + actual quotes | Names resolve into provider discovery; real pools provide alternative asset/fee plans; show bounded candidate count |
| 0:50-1:15 | Frontier comparison | Distinguish per-plan minimal consent from Pareto trade-offs; never say global best |
| 1:15-1:45 | Exact plan review + wallet signatures | Select one plan, display amount/recipient/expiry/epochs and each required domain exception |
| 1:45-2:10 | Mixed-plan attempt | Genuine signatures for different plans fail verification; show revert and unchanged balances |
| 2:10-2:40 | Governed settlement | Submit through real Bloxchain account; show actual router/pool event and supplier balance increase |
| 2:40-3:00 | Replay rejection and limits | Second settlement fails; expose tx links, live URL, candidate bounds and unaudited testnet status |

Mining waits may be edited out transparently. If an adversarial transaction cannot be mined during recording, show the earlier actual transaction with its time, or explicitly label a simulation; do not invent a revert receipt. Include an account-layer denied action in the video or clearly linked evidence, not only a verifier-level failure.

## Demo preparation

Register buyer/provider names, initialize policy/intent and funded account ahead of recording. Clear governance setup holds first. Use disposable wallets with visibly different addresses. Generate quotes shortly before signing, and ensure deadlines survive the real account lifecycle. At least two candidate plans need live quote evidence; do not assume fixture numbers will exist on-chain.

Have a plan requiring two consents for the mixed-plan test; if live candidates only need one each, construct a separate real candidate whose base predicates require two without altering hard bounds or prices. Use a distinct intent for adversarial rehearsal so stale signatures do not contaminate the final happy path. Record the policy setup that makes the conflict genuine.

## Judge interaction

Let the judge inspect alternatives and pick one; required authorities sign their own exact exceptions. If one builder operates all role wallets, disclose it. Show decline, stale quote and already-settled states. Expose technical details on demand: full typed object, raw base units, policy root and contract/tx links.

Expected questions: Why not a multisig? Because different plans require different domain-specific amendments, all bound to exact economics; unanimous signatures alone do not choose a safe plan. Is it original? Individual components are prior art; the specific bounded integration is our contribution hypothesis. Is it AI? Deterministic solver is core, optional tool-calling assists discovery/explanation. Is it secure? Test evidence covers stated properties, custom contracts are unaudited and root governance remains trusted.

## Failure handling and rehearsal

If network fails, show a timestamped real successful receipt and explain live failure; keep a clearly labeled local fixture for explanation only. No cosmetic "success" fallback. Rehearse cold start, quote expiry, mixed-plan failure, true settlement, replay and restart three times; record failures. Confirm live URL from a separate browser and ensure a judge can view records without builder credentials.

## Demo fixture (concept only)

Spec/solver-fixtures.json contains synthetic integer amounts: base treasury budget 100, hard ceiling 110, default accepted asset OUT-A and fee 500; competing plans vary amount, asset and fee. These numbers are designed to test minimal/Pareto semantics, not purported Uniswap prices. Replace with actual quotes in live mode.


# Submission checklist and evidence ledger

All boxes begin unchecked. An unchecked box is outstanding work, not an implementation defect already observed. See document 12 for verified official rule summaries and links.

## Product and protocol

- [ ] All P0 functional and non-functional acceptance results attached with actual outcomes.
- [ ] Hash parity vectors generated and verified across viem/Solidity.
- [ ] Exact-plan approvals demonstrated; mixed-plan attack, stale epochs, replay and double settlement rejected.
- [ ] Immutable hard constraints and fail-closed atomic output checks verified.
- [ ] Inclusion-minimal/Pareto terminology and bounded-space limits visible.
- [ ] Fixture/local fork/live modes distinguishable everywhere.

## Integrations

- [ ] G-PC actual governed account, current compatible packages/official origin and allowed + account-layer rejected on-chain actions.
- [ ] G-ENS registered live names, real record-driven discovery and externally working demo URL.
- [ ] G-UNI official pool/router swap and measured input/output balance evidence.
- [ ] Current network, SDK versions, account delays and allowance boundaries recorded.
- [ ] README links integration files and actual lines at final commit; explorer URLs resolve.
- [ ] Root FEEDBACK.md contains actual sponsor experience, including failures and gaps.
- [ ] Both feedback forms completed by team with repo/file URLs; confirmations recorded.

## Event and repository

- [ ] Recheck official deadline, selected track and current rules in dashboard.
- [ ] Public repo open-source license chosen after dependency license review.
- [ ] Incremental commits preserve actual chronology; no rewritten history pretending earlier work happened during event.
- [ ] Prior research/code/design/assets disclosed with dates and reuse boundaries.
- [ ] Up to three selected partner targets are the intended ones; no unsupported eligibility claim.
- [ ] Setup reproduces pinned dependencies and chain configuration; no private credentials.
- [ ] Live demo accessible; human-narrated video meets the current requirements in document 12.
- [ ] Final submission text reports actual completed behavior, limitations and evidence.

## AI assistance and meaningful human contribution

- [ ] AI-ASSISTANCE.md identifies tools/models, generated/assisted files and human review by artifact.
- [ ] Include this package's specs, user brief, planning artifacts and relevant prompts; sanitize secrets without hiding material AI assistance.
- [ ] Human contribution ledger records actual architecture decisions, code/debugging, tests, wallet/governance operation, UX work and narration as performed.
- [ ] Humans review threat model, signed fields, live deployment roles, test results and final claims.
- [ ] Do not claim human contribution from merely owning the account, copying generated code or signing a submission. Organizer judgment remains decisive.
- [ ] No fabricated review, interview, test or form-completion records.

## Customer validation and originality

- [ ] Label unvalidated demand and originality hypothesis.
- [ ] Cite primary sources and acknowledge close prior art.
- [ ] Do not present historical AI scores as organizer ratings, measured success or winning probability.

Final write-up fields: project problem; exact protocol behavior; sponsor integration evidence; repository/live URL/video; what is new versus reused; AI/human contributions; known limitations. Populate from verified final state, not this planning checklist.


# Primary source register and verification record

Checked 5 December 2026 IST. Source support means the cited source was inspected; it does not mean this project's integration was executed. Prior ChatGPT conversation is context, not independent evidence. Its latest ten turns were recovered, including the selected ConsentFrontier direction and simulator correction. RecallGraph deferral is preserved as a project decision; this task makes no new cross-chat memory claim.

## Evidence tiers

VERIFIED-SOURCE: primary text inspected. INDEXED-PRIMARY: official content obtained through search index, direct retrieval failed; may lag. UNVERIFIED-RUNTIME: no live implementation/RPC execution performed. PROPOSED: our design/acceptance criterion. UNVALIDATED: customer/originality/business hypothesis.

| ID | Primary source | Evidence used | Retrieval / limitation |
| --- | --- | --- | --- |
| S-01 | [ETHGlobal submission guidelines](https://ethglobal.com/events/agenticmarkets/info/details) | Rule summary centralized in document 12 | INDEXED-PRIMARY; direct open failed |
| S-02 | [ETHGlobal prize directory](https://ethglobal.com/events/agenticmarkets/prizes) | Sponsor condition summary in document 12 | INDEXED-PRIMARY; direct open failed; not organizer confirmation of our eligibility |
| S-03 | [Bloxchain Protocol source](https://github.com/PracticalParticle/Bloxchain-Protocol) | Governed account model, examples and support boundaries | Official repository/search text; not an exhaustive code audit |
| S-04 | [Bloxchain deployment catalog](https://github.com/PracticalParticle/Bloxchain-Protocol/blob/main/official-deployed-addresses.json) | Sepolia official row, shared catalog/address and gas notes in document 16 | VERIFIED-SOURCE, mutable main branch; no bytecode/RPC verification |
| S-05 | [ParticleCS developers](https://particlecs.com/developers/) | Package/ABI/bytecode compatibility rule | Indexed official content; older product text may lag catalog |
| S-06 | [Bloxchain docs index](https://docs.bloxchain.app/) | Account and SDK entry points | VERIFIED-SOURCE; several nested pages unavailable through retrieval |
| S-07 | [ENSv2 app tutorial](https://docs.ens.domains/ensv2/tutorial-app-developers/) | Test chain/library behavior | VERIFIED-SOURCE via official indexed text; no actual resolution |
| S-08 | [ENSv2 readiness](https://docs.ens.domains/web/ensv2-readiness/) | Supported viem compatibility floor | Official indexed text; latest npm release not fetched |
| S-09 | [ENS deployments](https://docs.ens.domains/learn/deployments/) | ENSv2 versus legacy test deployment | Official indexed text; current resolver bytecode unverified |
| S-10 | [Uniswap v3 Ethereum deployments](https://developers.uniswap.org/docs/protocols/v3/deployments/v3-ethereum-deployments) | V1 SwapRouter02 reference | Official indexed text; exact ABI/source must be pinned |
| S-11 | [Uniswap API chains](https://developers.uniswap.org/docs/trading/swapping-api/supported-chains) | Optional API router version/support constraints | VERIFIED-SOURCE; separate from direct v3 adapter |
| S-12 | [EIP-712](https://eips.ethereum.org/EIPS/eip-712) | Canonical typed hashing basis | VERIFIED-SOURCE; not application replay protection |
| S-13 | [AP2 authorization](https://ap2-protocol.org/ap2/agent_authorization/) | Existing mandate/key-binding prior art | Official indexed text; not audited for full equivalence |
| S-14 | [OpenDeal showcase](https://ethglobal.com/showcase/opendeal-wg97w) | Agent procurement/discovery prior art | Original builder description; implementation claims not independently executed |
| S-15 | [YourTurn 2.0 showcase](https://ethglobal.com/showcase/yourturn-2-0-od7iw) | Bounded mandate/provider rules prior art | Original builder description; code/security not audited |
| S-16 | [Try Mandate showcase](https://ethglobal.com/showcase/try-mandate-o28rb) | Independent approval prior art | Original builder description; hardware flow not tested |
| S-17 | [Gurobi infeasibility analysis](https://docs.gurobi.com/projects/optimizer/en/current/features/infeasibility.html) | Existing feasibility-relaxation methods | Official documentation; not a proposed dependency |
| S-18 | [Next.js installation](https://nextjs.org/docs/app/getting-started/installation) and [v16 upgrade](https://nextjs.org/docs/app/guides/upgrading/version-16) | Version floors for that major | Official indexed text; current patched package version not resolved |
| S-19 | [Foundry installer](https://github.com/foundry-rs/foundry/blob/master/foundryup/README.md) | Version-managed setup path | Official source; forge absent from checked PATH |
| S-20 | [Ollama quickstart](https://github.com/ollama/ollama/blob/main/docs/quickstart.mdx) | Optional local inference route | Official source; no M4 model benchmark performed |
| S-21 | [ENS agent text records](https://docs.ens.domains/ensip/26/) and [payment preferences](https://docs.ens.domains/ensip/31/) | Standards review links for stretch implementation | Links provided by official challenge; full conformance not verified here |

## Retrieval and execution gaps

Terminal requests to npm registry and raw GitHub failed DNS resolution. No package manifests, latest-version JSON or catalog snapshot was successfully downloaded via terminal. Reference facts instead came from official web-accessible text. The evidence/ directory contains documentation checks and the task brief, not runtime integration receipts.

No contracts were compiled, no app installed, no testnet transaction sent, no ENS name registered, no feedback form submitted and no user interview conducted in this task. No competitor code audit or exhaustive originality search was performed. Machine artifact validation and document rendering are separate documentation checks recorded in BUILD-REPORT.md.

## Reverification protocol

At M0 fetch the current catalog and release tags, save exact commit/content hashes, installed package metadata and chain code hashes. Record read timestamps, chain/block hashes and RPC identity. Compare account roles and upstream lifecycle against the actual ABI. Before submission recheck dashboard rules and sponsor requirements. A new incompatible catalog/ABI requires updating adapter code, tests and documentation; never silently repoint an already signed plan.


# Decision log and handoff status

| ID | Decision | Status / reason |
| --- | --- | --- |
| ADR-01 | ConsentFrontier V1 is hackathon project; RecallGraph V5 is deferred personal project | Preserved from user direction |
| ADR-02 | Consent binds one exact plan digest | Mandatory correction to prior generic-toggle simulator |
| ADR-03 | Immutable intent bounds plus versioned policy exceptions | Prevent temporary consent from becoming permanent authority |
| ADR-04 | Non-upgradeable custom executor, separate registry | Stable verifying domain and explicit administrative boundary |
| ADR-05 | One Sepolia chain, one governed account, three distinct EOA authorities | Narrow MVP; cross-stack runtime proof pending |
| ADR-06 | Direct Uniswap v3 single-pool exact-input route | Genuine settlement with reconstructable calldata; API/Universal Router stretch |
| ADR-07 | Pool/fee universe is hard; one otherwise-disallowed fee can receive exact consent | Economic alternatives without arbitrary router target exceptions |
| ADR-08 | Bounded enumeration with fixed-plan minimality plus Pareto labels | Exact within stated space; no new algorithm/global optimum claim |
| ADR-09 | Gas units remain separate estimate in Pareto vector | Avoid unsourced currency conversion or false certainty |
| ADR-10 | Policy epoch changes invalidate all matching plan roots | Conservative fail-closed snapshot semantics |
| ADR-11 | Nonces/burns live in ConsentExecutor | One source for consume/revoke atomicity; registry identifies signer |
| ADR-12 | Bounded preconfigured account->executor allowance | Avoid assuming atomic account batching; root setup exposure disclosed |
| ADR-13 | ENS discovery is informative; on-chain enrollment is authoritative | Prevent name/endpoint change from granting funds authority |
| ADR-14 | Optional LLM; deterministic engine is correctness path | Lightweight M4 operation and untrusted model output |
| ADR-15 | Documentation first, implementation starts with integration feasibility | No implemented/tested contract claims at handoff |

## Known implementation decisions still requiring actual evidence

Exact latest npm versions and supported compiler; Bloxchain supported operation functions and delays; official deployment code hashes; actual test tokens/pools/liquidity; registered names/endpoints; hosting with persistent SQLite; final team/track eligibility. These are explicitly gated external facts, not permission to invent methods or omit verification.

## What exists at documentation handoff

Repository Markdown specifications, normative machine-readable interface/schema artifacts, synthetic solver fixtures, evidence templates, consolidated Markdown/DOCX/PDF and an archive. The builder script/documentation checks create no financial application. Application/contract folders in the architecture are planned only.

The next implementation action is M0. The first protocol coding action is shared hashing and parity vectors. No further ideation round is required.
