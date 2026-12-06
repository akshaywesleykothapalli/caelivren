# Eight-priority product expansion — acceptance, 6 December 2026
Scope: existing Caelivren testnet architecture. No new on-chain transactions, mainnet or real funds, public GitHub change, video or sponsor feedback submission.

| Priority | Working increment | Evidence gate | Remaining scope |
|---|---|---|---|
| P1 | Bounded natural-language proposals; explicit parse/review/apply. | Public browser accepted 0.00018 WETH highest-output, rejected 0.00021; parser tests. | Arbitrary language, alternate assets/suppliers and scheduling phrases deliberately refused. Parsing is deterministic, not LLM-based. |
| P2 | Strict AI advice JSON handoff, local explicit review/apply, fresh ENS and bounds; selected amount drives funding/approval/discovery. | Public inference fee 3000 at block 12282492; local applied 0.00018 and showed exact 180000000000000 wei approval at block 12282495. | New registered, signed and settled transaction not performed. Advice never supplies consent or calldata. |
| P3 | Adjustable cap, minimum output, duration and fee tiers; signer-scoped policy update and pause/resume editor with fresh epoch check and simulation. | Unit validation; local browser prepared bounds; live policy simulation PASS. | No policy-changing transaction submitted; no signer rotation UI. |
| P4 | Authenticated normalized ENS supplier lookup, live manifest validation and temporary shortlist. | Live existing supplier; malformed name tests; anonymous browser request 401. | No independent second supplier yet or generalized supplier payment UI. Independent test identity, ENS endpoint and reviewed policy/recipient setup required. |
| P5 | Scoped persistent business workspaces with live account owner/participant checks. | Service verifier and isolation tests. | No second governed treasury enrollment or generalized wallet-enabled account switch; settlement UI remains pinned to original demo. |
| P6 | Five-amount by two-fee V3 economic search with pinned block and solver. | Live read-only block 12282503: ten routes, no failures; integer sampling and cap tests. | Not exact-output, multihop, cross-exchange or global optimality. |
| P7 | Local invoices with verified supplier manifest, unique reference and matching finalized settlement receipt association; duplicate receipt prevention. | Disposable service test associated historical 7.014287 test USDC receipt with synthetic 6 USDC invoice; duplicate rejected. Not a customer invoice or proof of contractual attribution. | No full catalog, uploads or fulfillment. Authenticated user workflow requires wallet sign-in. |
| P8 | Recurring review schedules, pause/resume, durable deduplicated due items and optional operator worker. | Due, pause, duplicate/cross-workspace and operator generation tests. | Unattended payment execution not enabled; each occurrence requires fresh consent and wallet submission. Worker must be explicitly started. |

## Verification
- Public Pages deployment updated; P1/P2 browser flow verified without wallet writes.
- Local production build at localhost:3013 with isolated .tooling SQLite verification database. Actual user database not migrated or modified during browser tests.
- Browser verified private supplier, optimizer and business endpoints fail closed before sign-in.
- Read-only service checks: [supplier and optimizer](PRODUCT-EXPANSION-LIVE.json), [business service and synthetic invoice](PRODUCT-EXPANSION-BUSINESS.json). Internal actor was passed into disposable service test, not a user-authenticated HTTP session or new wallet approval.
- 183 application tests (17 files), 34 Solidity tests (1,000 fuzz runs), 16 parity assertions, TypeScript, production build, public bundle and dependency audit (zero advisories). No protocol or contract changes.
- Schema upgrade CF-1-db-3 -> CF-1-db-4 is additive and creates automatic backup before migration. Do not run old and new releases against the same database.
- Existing supplier manifest and finalized receipt evidence preserved.

## Next acceptance gates
Fresh full public settlement from reviewed proposal requires owner, broadcaster and applicable authority wallet reviews. Second independent supplier and second governed treasury require test identities and on-chain setup. Do not use real assets or unattended signing authority. Run review-only schedules with npm run schedules:review -- --once (or omit --once for local polling); signing and execution remain manual and consent-gated. Full enterprise catalog/organization management is not complete.

## Follow-up implementation and verification
- Treasury selector validates official Sepolia factory lineage, registry enrollment, distinct test participants, exact target allowlists, owner sign-only/broadcaster execute-only and revoked enrollment permission at a pinned block. Separate browser storage scopes prevent accidental draft reuse. Read-only live check passed existing treasury at block 12282569 and rejected a non-clone wallet; see [live result](TREASURY-SELECTION-LIVE.json). No independent second treasury was created or tested.
- Selected supplier names can be proposed locally and their HTTPS manifest, ENS recipient and enrolled authority must match before registering new bounds. Public agent handoff remains constrained to the demonstrated supplier. No second independent supplier verified.
- Policy editor now supports simulated signer rotation with distinct test-wallet validation and explicit current-authority wallet review. No signer rotation submitted.
- Bounded V3 optimizer accepts a selected account and supplier, checks the supplier authority, and uses the selected account's policies and nonce; no generalized exact-output/multihop claim.
- Due reviews now support creating a distinct, idempotent invoice after verifying current ENS identity and manifest; invoice reconciliation remains separately verified by finalized settlement receipt. Tests cover duplicate and unauthorized occurrence review. No new public payment.
- Latest check: 185 application tests, TypeScript and production build passed. No on-chain writes, remote pushes or public repository changes. Further public acceptance requires wallet-bound approvals for a fresh payment and an independently enrolled treasury/supplier. Autonomous signing remains forbidden.
