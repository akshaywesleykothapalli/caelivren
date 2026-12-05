# P4 — Permission revocation plan (awaiting user approval)

Status: R1 EXECUTED and verified (5 December 2026): tx 0x426caa39169728585a050c274bdaa218fb54f25f0e587f6bb7addb793afa254a, block 12276576, gas 2,874,076, fee 0.0000057 test ETH; enroll removed from OWNER and BROADCASTER, the other three still granted (evidence/governed-setup.json steps.revoke, evidence/P4-revocation-state.json after-r1); 7b fresh enroll simulated → NoPermission. R2 not executed (deferred until after P5). Sepolia only; test assets only.

## Current live state (read 5 December 2026, block 12276504; evidence/P4-revocation-state.json)

| Function | Selector | OWNER bitmap | BROADCASTER bitmap | Whitelisted target |
|---|---|---|---|---|
| PolicyRegistry.enroll | 0xc15596b7 | 8 (sign only) | 64 (execute only) | PolicyRegistry 0x045E…AaF8 |
| ConsentExecutor.registerIntent | 0xd34058f8 | 8 | 64 | ConsentExecutor 0x40C7…7Af6 |
| WETH.approve | 0x095ea7b3 | 8 | 64 | WETH 0xfFf9…6B14 |
| ConsentExecutor.settle | 0xab91cc5a | 8 | 64 | ConsentExecutor 0x40C7…7Af6 |

The account is enrolled (`enrolled = true`). Balances: broadcaster 0.00975 test ETH, owner 0.0397 test ETH.

## Why each permission exists

- **enroll** is bootstrap-only. The account is already enrolled, and the registry refuses a second enroll (`AlreadyEnrolled`). Policy changes are made directly by the policy signers, not by the account. Keeping this permission adds nothing.
- **registerIntent, WETH.approve and settle** are the running swap path. P5 needs them for a reproducible demo.
  - Known limitation: the Bloxchain whitelist fixes the target (WETH), not the arguments. The owner and broadcaster together could approve any spender for any amount. The executor itself still enforces every plan bound.

## Proposed writes

### R1 — now: revoke `enroll`

- **What:** one governed role batch. It removes `enroll` from OWNER_ROLE and from BROADCASTER_ROLE (two `REMOVE_FUNCTION_FROM_ROLE` actions).
- **Function registration and whitelist:** left in place. With no role grant, nobody can sign or execute the function.
- **Signatures:**
  1. The owner signs the role-batch meta-transaction (EIP-712, no gas).
  2. The broadcaster submits it to the account. Untick Added protection, gas limit 70,000,000, max base fee 0.005 gwei, priority 0.001 gwei.
- **Fork gas:** 795,502. Expected Sepolia fee at P3 prices is about 0.000002 test ETH.
- **Refusal proof:**
  - The owner signs a fresh enroll meta-transaction (a signature only).
  - The broadcaster's submission is evaluated by eth_call and must fail with `NoPermission`, raised by the Bloxchain permission check before the inner call. This is distinct from the inner `AlreadyEnrolled`.
  - No failed transaction is mined unless you ask for one.
- **Control:** a read-only check that registerIntent, approve and settle are still granted.
- **Reversible?** Yes. The owner can re-grant the permission through another governed role batch.

### R2 — optional, after the P5 demo is recorded: revoke `registerIntent`, `WETH.approve` and `settle`

- **What:** one governed role batch with six remove actions.
- **Fork gas:** 1,440,027.
- **Result:** the account can no longer register intents or settle. The ConsentFrontier path is closed until the owner re-grants it.
- **Refusal proof:** a fresh registerIntent fails with `NoPermission`.
- **Why it waits:** running it before P5 would break the reproducible demo.

## Fork rehearsal (passed; evidence/P4-revocation-rehearsal.json, not public evidence)

Setup was the same as P1 on a disposable Sepolia fork with throwaway accounts.

| Step | Result |
|---|---|
| R1 | enroll removed from both roles; the other three still granted |
| Fresh owner-signed enroll after R1 | `NoPermission` |
| registerIntent after R1 | allowed |
| R2 | all four removed |
| Fresh registerIntent after R2 | `NoPermission`; mined attempt reverted |

## Pre-write checks (run immediately before each write)

1. Chain 11155111; the connected account matches the expected owner or broadcaster address; the target is the governed account 0xd230…494b.
2. No pending broadcaster transaction. The broadcaster nonce equals the latest confirmed nonce.
3. The decoded meta-transaction equals the reviewed request (`assertSignedMatches`): selector ROLE_CONFIG_BATCH, exactly 2 (R1) or 6 (R2) remove actions, value 0.
4. eth_call simulation of the submission succeeds before MetaMask opens.
5. After mining: verify outer success and Bloxchain inner success, then re-read the permissions with `scripts/check-revocation-state.ts after-r1`.
