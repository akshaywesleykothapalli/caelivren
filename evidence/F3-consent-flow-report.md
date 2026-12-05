# F3 — Multi-party consent flow and lifecycle view

Date: 5 December 2026. Scope: FR-07 (exact-plan signing review by a separate authority) and FR-15 (lifecycle and audit view). No public transaction was sent.

## What changed

- **`/consent/<planHash>`** (`src/components/ConsentReview.tsx`, checks in `src/client/consent-check.ts`). An authority opens the link in its own browser and wallet, and reviews:
  - payer and amount;
  - recipient (with its ENS name);
  - minimum output and quote block;
  - pool and router;
  - deadline;
  - the intent's immutable bounds;
  - each exception, with its authority, change and consent status.

  Before any wallet request, the page:
  - re-hashes the plan and checks it matches the link (`planIntegrity`);
  - checks the server's typed data: primary type and CF-1 fields, bound to this plan, identical to the listed exception, window ≤ 900 s and ending by the plan deadline (`checkRequest`);
  - requires Sepolia, a connected account equal to the authority, and not the protected wallet.

  It builds the EIP-712 domain locally (`ConsentFrontier` v1), checks that the signature recovers to the authority, and POSTs it. The server verifies the signature again against the enrolled on-chain signer. Nothing is kept in browser storage.
- **Panel 05, steps 4–6, now on `/api/v1`** (`src/components/GovernedSwap.tsx`):
  - **Step 4:** server discovery shows the manifest URL and digest, the fee universe, the candidates and the selected plan.
  - **Step 5:** lists each required consent with its live status, with "Open consent page" and "Copy link".
  - **Step 6:** server preflight, then "Prepare exact settle call" with an Idempotency-Key kept in this browser. The prepared calldata is decoded and re-hashed here: it must be `settle()` for exactly this plan, intent and account. Then the existing owner-sign and broadcaster-submit governed path runs. The transaction hash is reported to `/operations/{id}/submitted`, and the operation status (CONFIRMED only on IntentSettled) is shown.
  - Plans, consents and signatures are no longer kept in localStorage; only public identifiers are.
- **`/intents/<intentId>`** (`src/components/IntentLifecycle.tsx`, read-only) shows:
  - the chain-projected intent and its bounds;
  - every discovered plan, linked to its consent page;
  - settlement operations, refreshed from receipts;
  - the sanitized audit trail.
- **Server:**
  - discover returns `selectedPlanHash`;
  - `GET /intents/{id}` lists plan summaries and operations;
  - plan reads show consents as stored or "used in settlement" (CONSUMED);
  - submitting a transaction is audited (`operation-submitted`).
- **Bugs found and fixed while testing:**
  - Operation audit entries had no `intent_id`, so they were missing from the intent's audit trail.
  - After settlement, plan reads showed the consumed consent as "missing".
  - The lifecycle page crashed rendering audit data that contained bigint values.

## Evidence

| Check | Result |
|---|---|
| HTTP fork rehearsal (`npm run build`, then `npx tsx scripts/rehearse-http.ts` → `evidence/F3-http-rehearsal.json`) | PASS, 9 steps, against `next start` (production build) on a Sepolia fork with a throwaway SQLite file. The ENS endpoint was repointed on the fork at the server's own manifest route. Covered: discover → authority page 200, plan re-hash, request check → stranger signature 403, consent for another plan 409, stored 201, repeat 200 (duplicate), public read without signature → preflight ready → settle without Idempotency-Key 400, prepared 202 with the same key returning the same operation, calldata re-hashed → settled → CONFIRMED → new prepare 409 → lifecycle SETTLED / CONFIRMED / consent CONSUMED, audit has 5 categories. |
| Browser check (production build on the fork, built-in browser) | `/consent/<hash>` shows "✓ Plan contents hash to …", the full plan and "✓ used in settlement". `/intents/<id>` shows 2 plans (DIAGNOSED, CONFIRMED), 1 CONFIRMED operation and 5 audit entries. No console errors on the current build. Panel 05 on the dev server renders the new steps without a wallet. |
| Unit tests (`tests/consent-check.test.ts`, 11) | Plan integrity (altered field, wrong chain, wrong executor). The request is refused for: another plan, a widened value, another authority, kind or policy version, a window over 900 s, an inverted window, a window past the deadline, an altered primary type or fields. |
| Regression | vitest 85/85; typecheck ok; Foundry 34/34; parity 16; API smoke 12; build 0 warnings; F1/F2 fork API rehearsal re-run PASS (output to scratch; F2 evidence unchanged). |

## Not covered, and limits

- **Fork shortcuts:**
  - The Treasury key was rotated to a throwaway key, and the account was impersonated to send the prepared call.
  - No owner-signed Bloxchain meta-transaction of server-prepared calldata was mined, and no MetaMask signature on the consent page was exercised.
  - Both need a live Sepolia run by the user: new intent, funding, approve and settle writes. This needs approval.
  - Transaction links on fork pages point to Sepolia Etherscan and do not exist there.
- **No session auth yet (F6):** anyone can call discover or prepare. Neither moves funds, and a consent is stored only if it recovers to the enrolled authority.
- **One server:** the consent page trusts the same server for the executor address it uses in the domain. A second, independent source is not implemented.
- **Settlements outside the server:** the P3 settlement was made before the API existed, so its intent page shows no plans or operations. Chain-event reconciliation is F5.
