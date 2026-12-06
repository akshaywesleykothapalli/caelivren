# P4 — End-to-end consent and security verification

Date: 5 December 2026. Network: Ethereum Sepolia (chain 11155111) only. Test assets only; no real funds.
Checks performed with AI assistance. This report records machine checks and chain reads. It is not a human review.

## 1. End-to-end trace (R1–R10)

Every step below is the live public flow from P1–P3. No new write was needed for P4: the existing settlement proves this exact flow.

| # | Step | Live proof | Evidence |
|---|---|---|---|
| 1 | Signed mandate: the governed account enrolls three policies (Treasury maxInput 0.0001 WETH; Supplier accepts USDC; Security fees [3000]) | enroll 6c `0x6d11125a…2a5b` | evidence/governed-setup.json |
| 2 | Provider identity: caelivren-supplier.eth resolves to 0x5988…25B2 with an endpoint record. It is block-pinned and fails closed. | ENSv2 resolution, 6/6 cases | evidence/ensv2-resolution.json |
| 3 | Financial objective: pay at least 6 USDC to the ENS-resolved supplier from at most 0.0002 WETH (immutable intent) | registerIntent `0xdb81ed83…fb96`, block 12276395 | evidence/governed-swap.json |
| 4 | Candidates: fresh Uniswap quotes for fees 500 and 3000 at pinned block 12276404, evaluated by the deterministic solver | — | evidence/governed-swap.json, src/swap/live.ts |
| 5 | Missing consent: amountIn 0.00015 exceeds the Treasury maxInput of 0.0001, so both candidates need Treasury consent. Fee 500 also needs Security consent, because only fee 3000 is allowed. | on-chain `preview` equals the solver's atoms | evidence/P3-swap-rehearsal.json (fork), panel 05 |
| 6 | Consent frontier: fee 500 (Treasury + Security, 7.035079 USDC) vs fee 3000 (Treasury only, 7.014287 USDC). The selected plan has the fewest authorities, then the best output. This is a bounded two-candidate frontier; no global optimum is claimed. | — | evidence/governed-swap.json |
| 7 | Plan-bound delta: the Treasury signs a ConsentDelta. Kind 1, maxInput 0.0001 → 0.00015 WETH, bound to planHash `0x014a7fbb…1204`, nonce 1796480257068, window 900 s. | signature recovered to 0x5456…2eD3 | panel 05, evidence/governed-swap.json |
| 8 | Unchanged constraints: recipient, assets, 0.0002 cap, 6 USDC floor, pools, fees, intent deadline and the Supplier/Security policies are not touched by the delta. | contract `_check` before `_verify` | contracts/src/ConsentExecutor.sol |
| 9 | Explicit approval and governed execution: the owner signs the meta-transaction, and the broadcaster submits it through the Bloxchain account | settle `0xa7010ef9…9141`, block 12276420 | evidence/governed-swap.json |
| 10 | Verified settlement: IntentSettled, 7.014287 USDC to the supplier (at least the 6.944144 minimum), Uniswap Swap event from pool 0x6Ce0…9b50, one DeltaConsumed, allowances 0, intent SETTLED | chain reads | evidence/governed-swap.json; `/api/gates` re-reads this live |

## 2. Negative tests: layer and actual result

Layers:
- **L** = live public transaction on Sepolia (mined).
- **E** = eth_call against the deployed Sepolia executor, with real state (archive block 12276419 or latest). Nothing is sent.
- **F** = Foundry unit test (local EVM, mocks).
- **K** = local Sepolia fork rehearsal (impersonated account; not public evidence).

| Property (N1/N2/C4) | Layer | Actual result | Source |
|---|---|---|---|
| Unauthorized execution: altered params with the original owner signature | L | Bloxchain inner failure InvalidSignature | governed-setup.json enroll6a |
| Unauthorized execution: owner submits without the broadcaster role | L | NoPermission | governed-setup.json enroll6b |
| Replay of a consumed governed signature | L | InvalidNonce(11, expected 12) | governed-setup.json enroll6d |
| Revoked permission: fresh owner-signed enroll after R1 | E | NoPermission | governed-setup.json revoke7b; fork: P4-revocation-rehearsal.json |
| Revoked permission: fresh owner-signed enroll after R1 | E | NoPermission | governed-setup.json revoke7b; fork: P4-revocation-rehearsal.json |
| Unauthorized caller of settle (broadcaster, owner, Treasury EOAs) | E | WrongAccount ×3 | P4-live-refusals.json |
| Direct EOA bypass of the governed account | F | WrongAccount | test_DirectEOABypassRejected |
| Missing consent | E, F | MissingDelta | P4-live-refusals.json; test_MissingApprovalReverts |
| Modified plan reusing the approved consent | E, F | InvalidDelta | P4-live-refusals.json; test_PlanMutatedAfterApprovalRejected, test_MixedPlanApprovalsRevert |
| Widened consent value under the original signature | E | InvalidDelta | P4-live-refusals.json |
| Tampered / invalid signature | E, F | InvalidSignature | P4-live-refusals.json; test_InvalidSignatureRejected, test_NoncanonicalHighSSignatureRejected |
| Wrong signer (valid signature, other key) | F, K | InvalidSignature | test_WrongSignerRejected; P3-swap-rehearsal.json |
| Wrong EIP-712 domain (other executor) | F | InvalidSignature | test_OtherExecutorDomainSignatureRejected |
| Wrong chain ID in the domain | F | InvalidSignature | test_OtherChainSignatureRejected |
| Expired consent, plan still live | F | Expired | test_ExpiredConsentRejectedBeforePlanDeadline |
| Consent not yet valid | F | Expired | test_NotYetValidConsentRejected |
| Expired plan | F | Expired | test_ExpiredPlanRejected |
| Replay after settlement (same plan) | E | IntentInactive | P4-live-refusals.json (latest block) |
| Different plan, same intent, after settlement | F | IntentInactive | test_DifferentPlanCannotSettleSameIntentTwice |
| Consent nonce reuse (burned / fresh intent) | F | NonceUsed | test_BurnedNonceCannotBeUsed, test_NonceCannotBeReusedOnFreshIntent |
| Unnecessary or duplicate consent | F | ExtraDelta / InvalidDelta | test_UnnecessaryApprovalReverts, test_DuplicateAuthorityDeltaRejected |
| Revocation: policy paused by its signer | F | PolicyStale (old refs), PolicyPaused (current refs) | test_PausedPolicyRevokesSignedConsent |
| Policy change after planning | F | PolicyStale | test_SatisfiedDomainPolicyChangeInvalidatesPlan |
| Unauthorized recipient | E, F | HardConstraint | P4-live-refusals.json; test_RecipientCannotBeChangedEvenWithNewSignatures |
| Unauthorized output asset | F | HardConstraint | test_UnauthorizedOutputAssetRejected |
| Immutable cap / output floor override | F (fuzz 1000 runs) | HardConstraint | testFuzz_AmountsAboveImmutableCapRevert, test_OutputFloorCannotBeWaived |
| Escalation: impersonate a policy signer | F | WrongAuthority | test_PolicySignerCannotBeImpersonated |
| Invalid settlement evidence: lying router / residual input / quote–calldata mismatch | F | OutputTooLow / InputMismatch / InvalidPlan | test_OutputBalanceChecksCatchLyingRouter, test_ResidualInputRevertsAtomically, test_QuoteCalldataMismatchRejected |
| Atomic failure | F | full rollback | test_FailedSwapRollsBackIntentNonceAndBalances |
| Control: the exact approved args one block before settlement | E | OK | P4-live-refusals.json |

The E-layer refusals are evaluated by the real deployed contract on real state. They are eth_call results, not mined failed transactions.

## 3. Repository checks (executed 5 December 2026)

| Command | Exit | Result |
|---|---|---|
| `npm test` (vitest) | 0 | 3 files, 25 tests passed |
| `npm run typecheck` | 0 | no errors |
| `npm run test:contracts` (Foundry 1.7.1) | 0 | 34 passed, 0 failed (26 earlier + 8 new P4 negatives); evidence/P4-foundry-tests.txt |
| `npm run test:parity` | 0 | 16 TypeScript/Solidity hash parity assertions across 5 plans (local Anvil) |
| `npm run test:api` | 0 | 12 API smoke assertions, no transaction |
| `npm run build` (Next.js) | 0 | compiled; no warnings after the gates-route fix |
| `npx tsx scripts/check-live-refusals.ts` | 0 | 10/10 rows as expected |

Regression found and fixed: the `@foundry-rs/forge` npm shim always exits 0. Before this fix, `npm run test:contracts` exited 0 even with a failing test (shown with a temporary always-failing probe test, since removed). `scripts/forge-desktop.mjs` now runs the platform binary directly. The same probe now exits 1. Earlier phase records that relied on that exit code are still valid on their own terms: their logs show 0 failed.

Not available: the repository has no lint script and no Playwright or browser-test tooling. The browser check was manual, in the built-in browser pane (section 4).

## 4. UI status

- Fixture view: labelled "Fixture environment", "SYNTHETIC" and "SIMULATED". Its attack buttons say they are UI simulations, and that Solidity tests verify the real EVM behaviour. No false live claim.
- Integration view, before P4: it said every sponsor gate "remain[s] pending" and that public settlement was "unverified". That contradicted the evidence.
- Integration view, now: a new `/api/gates` re-reads every gate from Sepolia at request time:
  - enrolled policy;
  - both ENS names resolving OK;
  - both pools present;
  - intent status SETTLED, plus a receipt with IntentSettled.

  The banner and the gate list render only that chain-read result, with evidence paths and transaction links. When a read fails, the gate shows "read failed" or "pending", never verified. All four gates currently read VERIFIED (block 12276465 at check time).
- Panel 05 keeps its live in-progress state only in browser localStorage. The recorded settlement is shown through the gates list.

## 5. Outstanding risks and limitations

1. **Bootstrap permission revoked (R1); demo permissions remain.** R1 (tx `0x426caa39…254a`, block 12276576) removed `enroll` from OWNER and BROADCASTER. A fresh owner-signed enroll is now refused with `NoPermission` (eth_call). `registerIntent`, `WETH.approve` and `settle` stay granted for the P5 demo; R2, which revokes them, is deferred until after P5. The `WETH.approve` permission constrains the target (WETH), not the spender or amount.
2. **Signer revocation not tested live.** Pause or rotation of a policy signer is unit-tested only (F); it has not been exercised on Sepolia.
3. **ENS ownership.** The owner holds both ENS names. That is the demo arrangement, not independent supplier identity. Resolver provenance has not been independently verified.
4. **Bounded frontier.** It covers two candidates (fees 500 and 3000) at one amount. Minimal consent is relative to this model only.
5. **Test assets and a single settlement.** Only test WETH and USDC were used. There was one public settlement; no load or MEV testing.
6. **Supplier endpoint is local.** The supplier endpoint record is a local URL (`http://127.0.0.1:3010`), allowed only for localhost.

## Exit

C4 is PASS, subject to user review. It rests on:
- the reproducible live happy path;
- all C4 negative categories exercised with the layer recorded;
- an unauthorized-execution rejection (L) and a modified-plan-reuse rejection (E, F), both evidenced;
- all repository checks green after the regression fix;
- UI status derived from chain reads.

R1 revocation executed and verified. Still open: R2 (deferred until after P5) and risk 2 (signer pause/rotation is unit-tested only). Ready for P5.
