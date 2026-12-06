# F0 — Functional gap plan (after P5)

Date: 5 December 2026. User direction: complete every functional requirement and make the system work end to end; UI polish comes last; no public push yet.

Sources: docs/04 (FR-01…FR-20), docs/07 (data), docs/08 (API), docs/11 (agent), docs/23 (amendment).

## Resume status — 6 December 2026

F1–F8 are implemented and verified. F4 7a, 7b and 7c are complete on Sepolia; the existing intent is CANCELLED and the finalized server projection and refusal paths passed. See F4-cancel-live.json, PHASE-ACCEPTANCE.json and ../PROGRESS.md. Do not repeat the cancellation transactions. Release readiness is now the active workstream.

## Original gap assessment (historical)

| FR | Requirement | Status now | Gap |
|---|---|---|---|
| FR-01 | ENSv2 discovery; endpoint change affects discovery; fail closed | Met locally (F2) | Discovery fetches the manifest named by the ENS endpoint record. A record change changed the candidates on a fork (evidence/F2-api-report.md). Live, the record is still a localhost URL. |
| FR-02 | ≥2 live quote-backed plans | Met (fee tiers) | Candidates are fee tiers only. Asset alternatives depend on the manifest (F2). |
| FR-03 | Immutable bounded intent | Met | — |
| FR-04 | Diagnose policies per candidate | Met in solver and panel | Not exposed through an API or export. |
| FR-05/06 | Inclusion-minimal sets, bounded Pareto, candidate manifest export | Solver met | No candidate-manifest export. |
| FR-07 | Exact-plan signing review | Met locally (F3) | `/consent/<planHash>`: the authority reviews and signs in its own browser; checks run before signing; the server verifies. A live MetaMask run on Sepolia is still to do (evidence/F3-consent-flow-report.md). |
| FR-08…11, 17 | Consent verification, binding, policy/timing, single settlement, atomicity | Met (contract plus live proof) | — |
| FR-12 | Genuine Uniswap settlement | Met | — |
| FR-13 | Governed execution, denial | Met | — |
| FR-14 | Cancel intent / burn nonce | Contract and tests only | No governed cancel path and no live burnNonce. `cancelIntent` has no guard or role permission on the account. |
| FR-15 | Audit lifecycle; restart/retry never duplicates payment | Partial (F1, F3) | Persistence, operation ledger, idempotent prepare and the `/intents/<id>` lifecycle view exist. Chain-event reconciliation (F5) is missing. |
| FR-16 | Truthful modes | Met | Check again for new API responses (`mode` field). |
| FR-18/19 | LLM tool-calling, local model | Deferred (P1, docs/23) | Optional. Do it only if the user asks. |
| FR-20 | Fresh-checkout reproducibility | Not run | Clone into a gitignored folder and run every check. |
| API (docs/08) | `/api/v1` with auth, idempotency, rate limits, error envelope | Missing | Only ad-hoc routes exist. |

## Work order (functional first, UI last)

1. **F1 — Persistence and core API.** SQLite through built-in `node:sqlite` (Node 22.14; no new dependency), file in `data/` (gitignored). Migration from `spec/schema.sql`. Endpoints:
   - `GET /api/v1/health`
   - `GET /api/v1/intents/{id}` (chain projection)
   - `POST /api/v1/intents/{id}/discover` (ENS, then quotes, then solver; frozen snapshot, persisted plans)
   - `GET /api/v1/plans/{hash}`
   - `POST /api/v1/plans/{hash}/consents` (EIP-712 recompute, signer must be the enrolled authority, store)
   - `POST /api/v1/plans/{hash}/preflight` (eth_call settle with the stored consents)
   - `POST /api/v1/plans/{hash}/settle` (prepared governed request; the wallet still signs and submits)
   - `GET /api/v1/operations/{id}`

   Stable error envelope, `mode` on every response. Unit and route tests.
2. **F2 — Manifest-driven discovery (FR-01, FR-02).** Fetch the provider endpoint from ENS with SSRF rules: https on public hosts only; localhost only in local mode. Limits: 5 s, 64 KiB, no redirects, schema-validated. The manifest's accepted assets and fees shape the candidate universe, intersected with the hard bounds. Test: changing the endpoint changes the candidates. Fail-closed cases.
3. **F3 — Multi-party consent flow (FR-07).** Panel 05 moves onto the API. The Treasury (or any authority) opens a plan link in its own browser or wallet, reviews the full plan and its own delta, and signs. The server verifies and stores the consent. The owner then runs preflight and settles. Lifecycle and audit view (FR-15).
4. **F4 — Cancel and revocation (FR-14).** Governed `cancelIntent`: needs a guard registration plus role grants (new Sepolia writes, needs approval). Live `burnNonce` by the Treasury signer (Sepolia write). Fork rehearsal first.
5. **F5 — Reconciliation and idempotency (FR-15).** Chain-event indexer for the executor's events, with reorg handling by blockHash. The operation ledger refuses a duplicate settle (409). Recovery after a restart.
6. **F6 — Auth and request safety (docs/08).** EIP-4361 challenge/session, CSRF/origin checks, Idempotency-Key, rate limits, participant access rules.
7. **F7 — Fresh-checkout reproducibility (FR-20).**
8. **F8 — UI polish** (last).

Each step: tests, evidence file, PROGRESS row, commit at the step boundary when the user approves. Sepolia writes (F4, any live reruns) need explicit approval and a fork rehearsal first.
