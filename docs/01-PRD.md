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
