# Caelivren implementation status

Updated 5 December 2026 (Asia/Kolkata). All new source, installed dependencies, build output and evidence are in `/Users/akshaywesley/Desktop/Caelivren`. The original documentation folder was imported as a baseline. No public upload or submission has occurred.

## Delivered and checked

| Component | Result and evidence |
| --- | --- |
| Consent workspace | Running at http://127.0.0.1:3010. Browser-checked desktop and 375px layouts, plan isolation, intent-wide fixture lock, live diagnostics and quote rendering. Fixture approvals remain explicitly simulated. |
| Deterministic solver | 5 tests pass; bounded candidate space, independent domain exceptions, inclusion-minimal fixed-plan sets, 2D Pareto (authority count/input cost). `evidence/solver-tests.txt`. |
| Protocol contracts | PolicyRegistry and ConsentExecutor compile. 26 Foundry tests pass, including 1,000 fuzz runs for immutable maximum input. Replay, competing plans, stale policy, hard-floor, signature, exact delta-set and atomic balance cases. `evidence/foundry-tests.txt`. |
| Independent signing | 16 viem/Solidity hash comparisons across 5 plans pass on local Anvil. `evidence/eip712-vectors.json`. |
| Bloxchain public reads | Official SDK catalog, live bytecode, linked runtime and factory implementation pin checked on Ethereum Sepolia. `evidence/integration-preflight.json`. |
| Full local fork | Official factory creates account. Separate owner signer/broadcaster executes meta approval in four seconds. Custom executor settles with exact-plan Security delta through actual forked Uniswap v3 contracts. Recipient/input balances, settled intent, cleared router allowance and revoked bootstrap approval checked. All five checks PASS. `evidence/bloxchain-fork.json`. These receipts exist ONLY on a disposable local fork. |
| Genuine public quotes | Two public Ethereum Sepolia USDC/WETH pools returned live quotes; no public swap. `evidence/live-quotes.json`. |
| Server/API | Nine API smoke assertions pass. Origin checks, malformed input and unsigned official creation request verified. `evidence/api-smoke.json`. |
| Build | TypeScript and production build pass. Actual implementation test runtime Node 26.7.0 arm64, solc-js 0.8.39, npm-pinned dependencies. Minimum Node 22.14 is declared but not separately validated. |

## Wallet finding

prior project's checked-in settlement network was Whitechain Sepolia 1874. Caelivren uses Ethereum Sepolia 11155111. Public name [redacted prior ENS identity] resolved to `[redacted protected wallet]`, with approximately 120 test ETH at the recorded read. This is not proof of user ownership. No existing private key, seed phrase or .env secrets were opened, imported or copied. `evidence/excluded-wallet-check.json`.

## Required next work

1. User connects a separate user-controlled test wallet at http://127.0.0.1:3010; verify Ethereum Sepolia address and test balance. The user expressly prohibited using their real ETH or requesting spending approvals from their existing wallet. Never send a seed phrase or private key in chat.
2. Choose separately controlled owner, broadcaster and recovery addresses, review official account creation in the wallet, deploy the custom contracts and configure the verified permission path. Bootstrap token approval/enrollment/intent setup permissions must be removed; the operational broadcaster retains only settlement permission among project-added external schemas. Owner and recovery remain governance trust roots.
3. Register and resolve project ENSv2 buyer/provider names and required endpoint records; integrate record-driven provider discovery. Existing [redacted prior ENS identity] resolution is not this gate.
4. Wire real candidate quotes, intent registration, multiwallet typed-data signing and governed submission into the UI. Current live UI provides diagnostics and account-creation preparation, not a complete live settlement workflow. No persistent protocol database exists yet.
5. Execute and save public allowed/rejected account operations and genuine governed swap receipts. Complete sponsor forms, human review/contributions, human-narrated demo, dashboard rule confirmation and submission.

## Limits

All sponsor acceptance gates remain PENDING. No public project deployment, public settlement, ENSv2 project registration, customer validation, audit or human code review is claimed. Public testnet token ratios have no economic-price meaning. LLM/Ollama and gas-based ranking are deferred. Historical consolidated PRD exports describe a specification, not implemented capabilities; docs/23-Implementation-Amendment.md records the agreed cuts. There is no global optimality claim beyond bounded enumeration.

Run commands and architecture are in README.md. The local fork test needs working public RPC access and may fail if its pinned source block is unavailable. Disposable local signer keys are generated only in memory and never saved. Local history is AI-assisted and is not evidence of human authorship or organizer eligibility.

## Separate test wallet setup update

The existing real-funds address is now explicitly blocked in all account-creation roles, server-side and before wallet submission. Only Ethereum Sepolia can reach a creation request; account/network changes and mismatched factory/roles/calldata are rejected. Added 11 wallet-boundary tests; combined TypeScript suite now has 16 passing tests. All 12 API smoke assertions and the production build pass. Browser-checked setup guidance and the disabled creation control without a test wallet. See evidence/test-wallet-setup.json. No actual wallet request, public transaction or faucet request was sent by the agent. Awaiting the user's separate test-account public address.

## User-provided test account

The user supplied `0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f` for Caelivren Test. Public read at Sepolia block 12274910 found 0 test ETH, nonce 0 and no deployed code. No key or signing access was requested. The supplied screenshot still showed Base selected; Ethereum Sepolia selection and free faucet funding are pending. Evidence: evidence/test-account-balance.json. Recheck the balance after funding; the observation is a dated snapshot.

## Faucet funding verified

The user created Caelivren Test and requested free funding from Google Cloud's Ethereum Sepolia faucet. A public read at block 12274927 confirms 0.05 Sepolia test ETH at `0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f`. The account has nonce 0 and no deployed code. No project deployment or outgoing transaction has occurred. MetaMask's screenshot still displays Ethereum mainnet; select Sepolia and reconnect the test account to Caelivren before creating the governed account. Two separate test-only broadcaster/recovery addresses are still required.

## P0 baseline recovery (Claude Code)

Read-only recovery on 5 December 2026 at HEAD 39033d5. Typecheck, 16 Vitest, 26 Foundry (all AGENTS.md invariants), 16 parity and 12 API smoke checks pass; live preflight reads pass with all sponsor gates PENDING. Owner, broadcaster `0x6E99Df9334aeA3988403Ee53abB2327741652dE6` and recovery `0x1Aa33f84062d115c710bF9423fe82EbC43328752` all have nonce 0; no creation transaction exists. Public `cloneBlox` simulation with these roles reverts without a reason; cause not yet established. Evidence: evidence/P0-baseline.md, evidence/role-accounts.json. No wallet request or transaction was sent.

## P1 creation preflight (Claude Code)

Official BasicFactory/BasicAccount addresses and the Sepolia 100M gas overlay match the upstream catalog fetched 5 December 2026. On a local fork of Sepolia block 12275039, `cloneBlox` with the real owner/broadcaster/recovery succeeded (gasUsed 16,152,497, ~0.0000088 test ETH) and role reads matched. The P0 revert is from the public RPC simulation, not the contract. The app's prepared request is byte-identical to the simulated call. No public transaction yet; awaiting owner wallet approval. Evidence: evidence/P1-creation-preflight.md, evidence/creation-diagnosis.json.

## Public governed account created

On 5 December 2026 the user signed creation from Caelivren Test. Tx `0x471e94d908437b2dbe7e7a743ca5e58facb3c4f68a02d08e5b177a889d0f8ac6` (Sepolia block 12275093) created BasicAccount `0xd23036Ce512D177D03268aea8d35e1202B98494b`, an EIP-1167 clone of the official template. Owner, broadcaster, recovery and 86400 s timelock reads match. MetaMask wrapped the call in an EIP-7702 smart-account transaction and delegated the owner EOA; signature verification is raw ecrecover and unaffected. The receipt route now accepts wallet-wrapped creation by official factory log. Permissions, allowed/rejected operations and settlement remain unconfigured; the Bloxchain gate is still PENDING. Evidence: evidence/account-creation.json, evidence/P1-creation-preflight.md.

## Policy signers chosen

The user created three MetaMask accounts as PolicyRegistry consent authorities: Treasury `0x5456b67FB48489665A82Dc6eC18ae7d94F552eD3`, Supplier `0x5988851532b4f80751A94E39C7B48814e7bC25B2`, Security `0x38Db7522Ab25f11f1529D781602fA5D26fbC38Ed`. Public reads at Sepolia block 12275136 show no code and nonce 0 for each; all are distinct from the account and its roles. They must stay code-free until enrolment: they sign typed data only. Evidence: evidence/policy-signers.json. Setup plan: evidence/P1-setup-plan.md.

## Governed setup panel

Added panel 03 "Configure governed permissions" on Integration checks (`src/components/GovernedSetup.tsx`, shared logic `src/setup/governed.ts`, config route `app/api/setup/config/route.ts`). Each step is a wallet request reviewed by the user: owner deploys PolicyRegistry and ConsentExecutor, funds the broadcaster with 0.01 test ETH, and signs guard/role/enroll meta-transactions; the broadcaster submits. Three intended refusals are included (mutated parameters, wrong submitter, replay). The whole sequence passed a local-fork rehearsal with throwaway accounts (evidence/governed-setup-rehearsal.json); no public setup transaction has been sent yet. Typecheck, 16 Vitest and 12 API smoke checks pass; production build not rerun.
