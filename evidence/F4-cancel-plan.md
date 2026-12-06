# F4 — Cancellation and nonce burn: plan for the live Sepolia run

Date: 5 December 2026. Status: **partially executed; verified through 7a; 7b and 7c pending**. See F4-resume-verification.json and ../PROGRESS.md. Do not repeat funding, intent registration, consent signing/burning, or 7a from the historical sequence below. This needs the user's explicit approval: every write below is a new Sepolia transaction or signature, approved by the user in MetaMask. Test ETH only; no real funds. The protected wallet `[redacted protected wallet]` is blocked in code and must not be used.

## Why

FR-14 and T-11 require that authorized cancellation and nonce burning prevent later settlement, and that unauthorized callers fail. The contract and fork tests already show this (Foundry `test_BurnedNonceCannotBeUsed`, `test_CancelledIntentCannotSettle`; `evidence/F4-cancel-rehearsal.json`). The live account has no path to `cancelIntent`, and no live `burnNonce` has been sent.

## Historical pre-run state (read-only, `evidence/F4-cancel-state.json` → `before`, block 12276821)

- **`cancelIntent` (`0xd55f960d`):** not granted to OWNER or BROADCASTER, and not registered in the guard. A governed cancel would fail with `ResourceNotFound` (fork-verified).
- **Owner `0x6A1e…493f`:** 0.0397 ETH, no pending transaction.
- **Broadcaster `0x6E99…2dE6`:** 0.0097 ETH, no pending transaction.
- **Treasury signer `0x5456…2eD3`:** **0 ETH**, nonce 0, no code. It needs gas to send `burnNonce`.
- **P3 intent `0x6f74…3feb`:** SETTLED, so it cannot be cancelled. A new intent is needed.

## Sequence (panel 05 and the consent page; dev server on :3010)

| # | Who signs / sends | Action | Chain effect | Fork gas |
|---|---|---|---|---|
| 1 | Owner (direct) | Send **0.0003 ETH** to the Treasury signer | Gas for one `burnNonce` | 21,000 |
| 2 | Owner signs, broadcaster submits | `registerIntent` #2: same bounds builder as P3 (recipient = `caelivren-supplier.eth`, cap 0.0002 WETH, floor 6 USDC, fees 500/3000, 2 h deadline) | New ACTIVE intent | ~5M on Sepolia in P3 |
| 3 | — (server) | Discover plans for intent #2 | Nothing on chain | — |
| 4 | Treasury (signature only) | Sign the plan-bound ConsentDelta on `/consent/<planHash>` | Off-chain; stored after server verification | — |
| 5 | **Treasury (direct tx)** | "Revoke (burn nonce)": `executor.burnNonce(policyId, nonce)` | `NonceBurned`; that consent can never be used | ~50k |
| 6 | Owner signs, broadcaster submits | 7a guard batch: register `cancelIntent` and whitelist the executor as its only target | Guard config | 1.18M (fork) |
| 7 | Owner signs, broadcaster submits | 7b role batch: `cancelIntent` → OWNER sign-only, BROADCASTER execute-only | Role config | 1.22M (fork) |
| 8 | Owner signs, broadcaster submits | 7c `cancelIntent(intent #2)`, prepared by the server and decoded and checked in the browser | `IntentCancelled`; intent #2 CANCELLED | 0.41M (fork) |

Historical wallet settings from the original run are not instructions for the next submission. For any approved continuation, re-read current account/roles/pending nonces, simulate the fresh signed outer request, and review current network fee/gas requirements. Do not sign or send based solely on a fixed gas value from this document. Keep the Treasury a plain EOA.

**Historical cost estimate (not a current quote):** under 0.0001 ETH in total, based on P3/P4 fees of 0.0000057–0.0000167 ETH per governed transaction, plus the 0.0003 ETH transferred to the Treasury.

No funding, approval or WETH is needed: intent #2 is never settled.

## Checks after the run (read-only)

Run `npx tsx scripts/check-cancel-state.ts after <intent2Id> <policyId>:<nonce>`. Expected:
- `cancelIntent` OWNER sign + BROADCASTER execute = true.
- Intent #2 status CANCELLED. A direct cancel by the broadcaster or owner EOA gives `WrongAccount`.
- The burned nonce has `usedNonce = true`. A burn by a non-authority gives `WrongAccount`.
- No pending transactions.

On the server and in the UI:
- The burn and cancel operations are CONFIRMED.
- Preflight for the plan fails (the consent was burned, then the intent was cancelled).
- Prepare settle, rediscover and cancel again are each refused.
- `/intents/<id2>` shows the audit trail.

## Stop conditions

Stop if any of these happens:
- the wrong account or chain is selected;
- a pending transaction exists for a signer;
- a simulation is not OK before signing;
- the current simulation or reviewed gas requirements are not satisfied;
- the inner execution fails (a consumed meta-transaction must be re-signed, never replayed);
- MetaMask proposes a smart-account upgrade for the Treasury.

Report any unknown outcome before retrying.

## Permanent effect

`cancelIntent` stays enabled for the owner and broadcaster until revoked. Revoking it can go with R2 (after the demo), using the same `revokeRequest` path proven in P4.
