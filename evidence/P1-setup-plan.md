# P1 step 6 — public permission setup plan (proposal, 2026-12-05)

Status: PLAN ONLY. Nothing below has been sent. Each wallet action needs separate user approval (INSTRUCTIONS I3).
Source sequence: `scripts/fork-settlement.ts` (passed on a local Sepolia fork at block 12274594, disposable keys).

## Fixed inputs

| Item | Value |
| --- | --- |
| Governed account | `0xd23036Ce512D177D03268aea8d35e1202B98494b` (owner Caelivren Test, broadcaster `0x6E99…2dE6`, recovery `0x1Aa3…8752`) |
| Bloxchain definitions | `GuardControllerDefinitions`, `RuntimeRBACDefinitions` from the official catalog |
| Uniswap (Sepolia) | factory `0x0227628f3F023bb0B980b67D528571c95c6DaC1c`, router `0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E` |
| Tokens | WETH `0xfff9976782d46cc05630d1f6ebab18b2324d6b14` (input), USDC `0x1c7d4b196cb0c7b01d743fbc6116a902379c7238` (output) |

## Ordered writes

Signing model: the owner signs Bloxchain meta-transactions (EIP-712, no gas). The broadcaster submits them and pays gas. Bloxchain and ConsentExecutor verify signatures with raw `ecrecover`.

| # | Who acts | Action | Purpose / postcondition |
| --- | --- | --- | --- |
| 1 | Owner tx | Deploy `PolicyRegistry` | Code at new address; no admin role exists in the contract |
| 2 | Owner tx | Deploy `ConsentExecutor(registry, uniswapFactory, router)` | Immutable registry/factory/router read back equal |
| 3 | Owner tx | Send test ETH to the broadcaster | Broadcaster can pay submission gas |
| 4 | Owner signs, broadcaster submits | GuardController config batch: register `enroll`, `registerIntent`, WETH `approve`, `settle` under operation `CF_ACTION`; whitelist the target of each | `getFunctionWhitelistTargets(selector)` returns exactly the target |
| 5 | Owner signs, broadcaster submits | RuntimeRBAC role batch: OWNER_ROLE may sign, BROADCASTER_ROLE may execute, for those 4 selectors only | Role/function reads match |
| 6 | Owner signs, broadcaster submits | **Allowed**: `registry.enroll(authorities[3], maxInput, terms, fees)` through the account | `enrolled(account) == true`; policies v1 set |
| 7 | Broadcaster submits | **Rejected, mutated**: re-submit the step-6 owner signature with changed parameters (or an unregistered selector/target) | Reverted receipt at account layer; state unchanged |
| 8 | Any non-role account | **Rejected, unauthorized**: direct call to a governed function without role (fork precedent: outsider `executeRecoveryUpdate`) | Reverted receipt; recovery unchanged |

Deferred to P3 (same tested sequence): `registerIntent`, bounded WETH `approve(executor, amountIn)`, exact-plan `settle`, then a role batch that **revokes** the enroll/registerIntent/approve grants, and a rejected post-revoke `approve`.

Least-privilege note: steps 4–5 follow the tested sequence and grant all four functions at once. Between P1 and the P3 revocation, a WETH `approve` to any spender is executable, but only with a fresh owner signature. The account holds no tokens until P3. Alternative: grant only `enroll` now and the rest in P3 (two extra batches; that ordering is untested).

## Gas and funding (public estimates, block 12275114, base fee ~0.0004 gwei)

| Write | Estimate | Note |
| --- | --- | --- |
| Deploy PolicyRegistry | 8,191,098 gas | publicnode `eth_estimateGas` |
| Deploy ConsentExecutor | 26,237,944 gas | estimated with a stand-in registry address (constructor requires registry code) |
| Broadcaster submissions (4–7) | unknown on public chain | Fork limits were 12–15M, but Sepolia (Amsterdam/Glamsterdam pricing) used 4.8× fork gas for creation. Anvil 1.7.1 cannot simulate Amsterdam (`unimplemented Amsterdam`). Estimate each after the owner signs, before submission |

Cost bound at max fee 0.005 gwei + 0.001 priority and ≤100M gas: ≤0.0006 test ETH per transaction. Owner: 3 transactions ≈ ≤0.002. Broadcaster: ~8 transactions across P1 and P3 ≈ ≤0.005. Proposal: step 3 sends 0.01 test ETH from owner to broadcaster (owner keeps ~0.039). No faucet request needed. In every MetaMask prompt use Advanced fees (max base 0.005, priority 0.001); the market defaults reserve more than the balance.

## Blockers and decisions before step 1

1. **Policy authorities — RESOLVED 2026-12-05.** Treasury `0x5456b67FB48489665A82Dc6eC18ae7d94F552eD3`, Supplier `0x5988851532b4f80751A94E39C7B48814e7bC25B2`, Security `0x38Db7522Ab25f11f1529D781602fA5D26fbC38Ed` (user-created MetaMask accounts). Checked at Sepolia block 12275136: valid checksum, no code, nonce 0, distinct, no clash with account/roles/protected wallet (`evidence/policy-signers.json`). Original note: `PolicyRegistry.enroll` requires three distinct, nonzero signers, none equal to the account, all with **no code**. Caelivren Test now has EIP-7702 code, so it is ineligible. Recommendation: create three new MetaMask accounts (Treasury, Supplier, Security). They only sign typed data and never send transactions, so MetaMask cannot upgrade them. Reusing broadcaster/recovery would pass the contract check but merge the governance and consent roles.
2. **Smart-account upgrades.** MetaMask silently upgraded the owner on its first transaction. If it offers the same for the broadcaster, decline: it adds a wrapper call and code to the role account. Execution context stays the EOA, so role checks would still be expected to work, but this path is untested.
3. **Tooling gap.** No public flow exists for steps 4–7. `scripts/fork-settlement.ts` uses unlocked local keys. Needed: a scoped "Governed setup" panel on Integration checks. It would deploy from the owner via MetaMask, request owner `eth_signTypedData_v4` for each meta-transaction, and recover and check the signer off-chain. The user then switches MetaMask to the broadcaster and submits. It shows target, selector, parameters and estimated gas before every prompt. No keys in code or storage; signed payloads are held in memory only. Before any public write, run it end-to-end against a local fork with disposable accounts.
4. **Rejection evidence.** MetaMask will warn that steps 7–8 are expected to fail; the reverted receipt is the evidence. Each costs gas at the cap above.

## Tooling built and rehearsed (2026-12-05)

- `src/setup/governed.ts`: shared logic: function definitions, guard/role/enroll requests, owner signing (SDK recovers the signer from the contract digest; `assertSignedMatches` re-checks target, selector, params, requester, signer and chain), submission, `confirmGoverned` (outer + Bloxchain inner success), on-chain status reads. Inner gas cap 40M; signature TTL 30 min.
- `src/setup/public-config.ts`: public addresses (account, roles, signers, tokens, 0.01 ETH broadcaster funding).
- `app/api/setup/config/route.ts`: serves public config plus compiled registry/executor ABI and bytecode from `out/`.
- `src/components/GovernedSetup.tsx`: panel "03 / Configure governed permissions" on Integration checks. Role-gated buttons (owner vs broadcaster), Sepolia check before each request, protected-wallet block. Status from chain reads through the wallet's RPC; signed meta-transactions kept in memory only; addresses and hashes in localStorage.
- Step 6 runs in this order: 6a mutated parameters (broadcaster, expect revert), 6b owner submits without the broadcaster role (expect revert), 6c broadcaster submits (allowed), 6d replay (expect revert). Rejections are sent with an explicit 30M gas limit so they are mined.

Rehearsal `npx tsx scripts/rehearse-governed-setup.ts` → `evidence/governed-setup-rehearsal.json`: **PASS** on a local fork of Sepolia block 12275156. Random throwaway accounts, fresh BasicAccount; all nine steps behave as designed, and the three rejections revert with no state change. Fork gas (osaka rules) is not predictive: fork registry deploy used 1.16M gas against a public estimate of 8.19M.

Checks after the change: typecheck pass; 16 Vitest pass; 12 API smoke pass; `/api/setup/config` 200; panel rendered in the in-app browser with no console errors (no wallet connected there). `npm run build` was not rerun because the dev server shares `.next`.
