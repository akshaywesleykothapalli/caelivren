# API specification

Base path /api/v1. Machine-readable endpoints are in spec/openapi.json (OpenAPI 3.1). Request and response bodies use decimal strings for uint values, hex for bytes, and explicit mode. No endpoint returns a server-generated authority signature. APIs build and relay governed requests; they cannot bypass the wallet/account.

## Endpoints

| Method/path | Request | Success / semantics |
| --- | --- | --- |
| POST /auth/challenge | address, chainId | 201 server-generated EIP-4361-style exact message, one-use nonce, audience and expiry |
| POST /auth/session | challengeId, wallet signature | 201 verified session cookie; no authorization delegation |
| DELETE /auth/session | CSRF-protected current session | 200 revoke session and clear cookie |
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

## F5 operation lifecycle

GET /operations rechecks canonical receipt evidence and returns persisted detail including blockHash, event, amountOut/recipient when present, confirmations, and the configured finality policy. INCLUDED means mined; CONFIRMED requires a matching canonical executor event at the confirmation target. A successful outer receipt without the required inner event becomes FAILED once confirmed. RPC failures and inconsistent finalized/receipt data return RPC_UNAVAILABLE rather than fabricated pending/success results. ORPHANED requires review and is never automatically replayed.

Settlement preparation serializes an intent lock inside the SQLite write transaction, including PREPARED operations. Same-key retries recover the same result; different keys/competing plans return 409 while the lock is held. Only a confirmed deadline with no settlement allows an unacknowledged expired preparation to fail and release its lock.

## F6 implementation checkpoint

Every non-auth POST under /api/v1 uses the authenticated mutation boundary: exact fixed Origin, CSRF token, a fresh participant/authority check, UUID Idempotency-Key and a streamed 128 KiB JSON-object limit. JSON nesting is bounded. Discovery dispatches are limited to 10 per session/minute; all mutation requests to 30 per session/minute. Shared SQLite counters return Retry-After. Untrusted proxy headers never determine identity or origin.

EIP-4361 messages are created by viem/siwe with the deployment origin, Sepolia, a random 128-bit nonce and five-minute expiry. Login atomically consumes the challenge. Raw EOA/EIP-191 recovery is supported (including delegated EOAs); ERC-1271 contract-wallet login is not implemented. HTTPS cookies use __Host-caelivren-session, Secure, HttpOnly, Path=/ and SameSite=Lax. Explicit loopback HTTP development uses a separate cookie name. Session tokens are hashed at rest, rotated on login, bound to the deployment origin and revoked on logout. GET /auth/session returns the current user's CSRF token; no CORS access is enabled.

Idempotency results are stored for 24 hours per session/route/key with a canonical request digest. Completed retries return the original response; changed bodies conflict. An active request lease prevents a second worker dispatch. A five-minute abandoned lease may be reclaimed for local preparation; the independent operation ledger still holds the per-intent payment lock. This server has no automatic chain submission capability. Transient dependency errors remain retryable with the same digest.

POST /intents prepares exact registration calldata and a participant-only DRAFT. It never registers on chain; immutable bounds cannot be replaced under the same nonce. GET /intents/{id}/candidates exports paginated frozen diagnostics and discovery evidence without signatures or session metadata.

Production requires CAELIVREN_ORIGIN to be a fixed HTTPS origin and persistent SQLite storage. Rehearsals explicitly set CAELIVREN_EVIDENCE_MODE=fork and a depth confirmation policy; production defaults to live reads and finalized confirmation. No fixture fallback exists.
