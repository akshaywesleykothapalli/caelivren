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
