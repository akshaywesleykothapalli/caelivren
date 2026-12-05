# F1 — Persistence and core API (`/api/v1`)

Date: 5 December 2026. Scope: FR-15 storage foundation and the docs/08 core endpoints. No public transaction was sent.

## What was built

- **Storage:** `src/server/db.ts`. Built-in `node:sqlite` (Node 22; no new dependency). The file is `data/caelivren.sqlite` (gitignored), or `CAELIVREN_DB`. The migration applies `spec/schema.sql` idempotently and records `schema_version = CF-1-db-1`.
- **Wire format and errors:** `src/server/codec.ts` (uint fields as decimal strings; non-decimal input rejected) and `src/server/errors.ts` (stable envelope `{mode, error:{code, message, retryable, requestId}}`, `X-Request-ID`, 128 KiB body limit; unexpected errors are hidden as `INTERNAL`).
- **Chain projection:** `src/server/intents.ts`. An intent is read from the executor's `IntentRegistered` log and the registering transaction (direct or governed wrapper). Its bounds are accepted only if `hashHard` equals the logged `hardHash`. Status comes from `executor.status()`.
- **Plan services:** `src/server/plans.ts`.
  - **discover:** ENS supplier must equal the intent recipient. Then pools within the hard bounds, pinned-block quotes and the solver. The frozen snapshot and plans are persisted.
  - **consent-request:** full EIP-712 typed data, with a random nonce and a window of at most 840 s.
  - **consent submit:** recomputes the expected delta. The signer must be the enrolled authority at the current policy version. Policy not paused, nonce unused on chain; idempotent by digest.
  - **preflight:** `eth_call` of settle as the account.
  - **settle prepare:** requires an Idempotency-Key and one in-flight operation per intent.
  - **operation status:** CONFIRMED only when the receipt has `IntentSettled` for this plan.
  - **audit trail.**
- **Routes:** under `app/api/v1/`: health, intents/{id}, discover, audit, plans/{hash}, consent-request, consents, preflight, settle, operations/{id}, operations/{id}/submitted. The wallet still signs and submits; the server never holds keys.

## Evidence

| Check | Result |
|---|---|
| Local-fork end-to-end (`npx tsx scripts/rehearse-api.ts`) | PASS, 13 steps: `evidence/F1-api-rehearsal.json`. Impersonated account and a fork-only rotated Treasury key, so this is **not public evidence**. |
| Refusals in that run | Supplier name not resolving to the recipient → HARD_CONSTRAINT. Preflight/settle without consent → CONSENT_MISSING. Wrong signer → AUTHORITY_MISMATCH. Widened value, or consent for another plan → PLAN_MISMATCH. Idempotency-Key reused for another plan → IDEMPOTENCY_CONFLICT. Settle or rediscover after settlement → ALREADY_SETTLED. |
| Live Sepolia reads via the dev server | health 200. The P3 intent is projected as SETTLED with a hash-checked bound. discover → 409 ALREADY_SETTLED. Bad supplier name → 400 INVALID_SCHEMA. Unknown plan → 404. |
| Unit tests | `tests/server.test.ts`: codec, error-code mapping, envelope, idempotent migration, unique consent nonce, transaction rollback, JSON CHECK. vitest 42/42 in total. |
| Other checks | typecheck ok; Foundry 34/34; parity 16; API smoke 12; production build ok with 0 warnings. |

## Not yet done

These are later steps of F0:
- Discovery does not yet fetch the ENS endpoint manifest (F2).
- There is no SIWE session, rate limit or participant rule (F6).
- There is no chain-event reconciliation loop (F5).
- The UI panels still use their P3 browser-local flow (F3).
