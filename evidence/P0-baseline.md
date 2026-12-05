# P0 baseline — repository recovery (2026-12-05, ~14:35 IST)

Scope: read-only recovery. No wallet request, signature, transaction, funding or deployment was performed.

## Repository

- Root: `/Users/akshaywesley/Desktop/Caelivren` (confirmed as cwd of the next-server PID listening on 127.0.0.1:3010).
- Branch `main`, HEAD `39033d574f3f3635fc0222e8053138a434f28dac`.
- Pre-existing uncommitted work preserved: `AI-ASSISTANCE.md`, `PROGRESS.md`, `evidence/test-account-balance.json` (modified); `evidence/creation-cost.json`, `scripts/check-creation-cost.ts` (untracked).
- P0 additions: this file, `scripts/check-role-accounts.ts`, `evidence/role-accounts.json`. Baseline reruns refreshed timestamps/blocks in `evidence/eip712-vectors.json`, `evidence/integration-preflight.json`, `evidence/api-smoke.json`.

## Actual stack (from package.json / foundry.toml)

Next.js 16.5.0, React 19.3.1, TypeScript 7.0.2, viem 2.58.10, zod 4.6.7, @bloxchain/sdk 2.0.2, @bloxchain/contracts 2.0.0, OpenZeppelin 5.6.1, Vitest 5.1.2, Foundry 1.7.1 via npm with solc-js 0.8.39 (via_ir, cancun). Not present: Tailwind, shadcn/ui, React Flow, wagmi, SQLite runtime (only `spec/schema.sql`), Playwright, Ollama, ENS library. Planned-stack items in the handoff ARCHITECTURE A2 are not installed.

## Implemented components

- Protocol: `src/protocol/{solver,signing-types,hashes,types,fixtures,view}.ts` (bounded enumeration, inclusion-minimal consent sets, 2D Pareto).
- Contracts: `contracts/src/{PolicyRegistry,ConsentExecutor,CFTypes}.sol`; tests `contracts/test/ConsentExecutor.t.sol`.
- Adapters: `src/adapters/bloxchain.ts` (official catalog, bytecode/runtime checks, `prepareAccountRequest`), `src/adapters/uniswap.ts` (quotes).
- Wallet boundary: `src/wallet/testnet.ts` (blocks protected real-funds address, Sepolia-only, exact calldata check, `eth_sendTransaction` only after explicit button).
- Routes: `/`, `/api/fixtures`, `/api/preflight`, `/api/quotes`, `/api/account-request`, `/api/account-receipt`.
- Not implemented: ENS resolution/registration integration beyond preflight input, live intent registration, live typed-data signing, governed public submission, persistence.

## Baseline checks (this session)

| Command | Result |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm test` | exit 0; 2 files, 16 tests passed |
| `npm run test:contracts` | exit 0; 26 passed, 0 failed. All 7 AGENTS.md invariant Solidity tests present and PASS |
| `npm run test:parity` | exit 0; 16 TS/Solidity hash parity assertions, 5 plans, local Anvil |
| `npm run preflight` | exit 0; chain 11155111, block 12275026. Factory, implementation pin, linked runtime, Uniswap contracts PASS (bytecode reads). Governed account / ENSv2 / swap gates PENDING |
| `npm run test:api` | exit 0; 12 API smoke assertions against running server |
| `npm run build` | NOT rerun (would rebuild while dev server runs); prior result in `evidence/test-wallet-build.txt` |
| `npm run test:fork` | NOT rerun; prior local-fork-only result in `evidence/bloxchain-fork.json` |

Environment note: the agent shell blocks bare `node`/`curl`/`rm`; npm scripts and `npx tsx` ran under Node 22.14.0 (prior evidence recorded Node 26.7.0).

## Role accounts (public reads, `evidence/role-accounts.json`, block 12275029)

| Role | Address | Sepolia ETH | Nonce (latest/pending) | Code |
| --- | --- | --- | --- | --- |
| Owner (Caelivren Test) | `0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f` | 0.05 | 0/0 | none |
| Broadcaster | `0x6E99Df9334aeA3988403Ee53abB2327741652dE6` | 0 | 0/0 | none |
| Recovery | `0x1Aa33f84062d115c710bF9423fe82EbC43328752` | 0 | 0/0 | none |

Broadcaster/recovery addresses pass EIP-55 checksum exactly as transcribed (strong evidence against a typo, not proof of wallet control). Owner nonce 0 means no governed-account creation transaction has been sent from the owner.

## P1 blocker found

- `cloneBlox(owner, broadcaster, recovery, 86400)` on factory `0xd0B7fb73518a6F02A06213c909EcB9F410C48Da8` reverts in `eth_call`/`estimateGas` against publicnode at gas 16,777,216 / 30M / 100M ("execution reverted", no reason). Same failure with placeholder roles (`evidence/creation-cost.json`).
- The installed Bloxchain catalog states Sepolia is a raised-tx-gas network: observed DET mint ~76.7M gas, `sendWithGasLimit` 100M. Hypothesis (unverified): the public RPC clamps call gas below the requirement, so simulation runs out of gas. Not yet confirmed.
- Cost: at the observed maxFeePerGas 632,584 wei, a 100M gas limit reserves 63,258,400,000,000 wei (~0.0000633 ETH), well below the owner's 0.05 ETH. No funding need identified. Recompute before requesting approval; fees fluctuate.
