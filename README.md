# Caelivren

A local implementation of precise, plan-bound consent resolution for autonomous settlement. All project code, dependencies, evidence and build output live in this Desktop directory.

## Run

```sh
npm ci
npm run dev -- --port 3010
```

Open http://127.0.0.1:3010 in a normal browser. Use the browser with your wallet extension for Connect wallet. Fixture mode creates no wallet signatures or transactions.

## What works now

- Next.js consent comparison/review UI, isolated per-plan simulated approvals, intent-level fixture lock, attack panel and explicit simulation labels.
- Bounded deterministic solver with fixed-plan inclusion-minimal consent sets and two-dimensional Pareto comparison (authority count, common-token input cost).
- Solidity PolicyRegistry and ConsentExecutor: immutable registered intent bounds, all three policy epochs, exact EIP-712 deltas, scoped nonces/burns, one settlement per intent, atomic swap/balance checks and pinned router/factory.
- Local Foundry adversarial/fuzz tests and independently executed TypeScript/Solidity hash-parity vectors.
- Live Sepolia preflight using Bloxchain SDK 2.0.2/contracts 2.0.0: official catalog, actual bytecode, linked account-runtime comparison and factory implementation pin.
- Local Sepolia-fork integration: official account creation, immediate signed meta approval, registered/whitelisted executor calls, exact-plan signed delta and a real forked Uniswap swap; setup approval permissions revoked afterward. This sends no public transaction.
- Live read-only Uniswap v3 quotes from two public Sepolia USDC/WETH fee tiers.
- Wallet-based preparation of official BasicAccount creation, after linked-runtime verification. This does not configure roles or submit any transaction without the user's wallet action.

## Checks

```sh
npm run typecheck
npm test
npm run contracts:compile
npm run test:contracts
npm run test:parity
npm run test:fork
npm run test:api # dev server on port 3010
npm run preflight
npm run quotes
npm run build
```

Exact outcomes and dates are in `PROGRESS.md` and `evidence/`. Foundry uses the pinned solc-js compiler through `scripts/solc-wrapper.cjs`; Foundry binaries are installed locally by npm. The wrapper keeps generated signature-cache data in this Desktop project after each run.

## Live work still required

No project-controlled public Bloxchain account has been created or funded in this task. No Caelivren contracts have been deployed publicly. No allowed/rejected governed operation, project ENSv2 registration or genuine governed settlement has been demonstrated. All sponsor gates remain pending. Local mocks are not sponsor integrations.

The UI is a fixture workflow plus live setup/read diagnostics; the full signing/persistence/settlement API in the original specification is not implemented yet. User wallet interaction is required before public-chain setup. Never paste a private key or seed phrase into the app or chat.

prior project's checked-in settlement configuration uses Whitechain Sepolia (1874), which differs from Ethereum Sepolia (11155111). A public check of [redacted prior ENS identity] found an address with Ethereum Sepolia test ETH; ownership must be established by connecting the corresponding wallet, not inferred from name resolution.

## Specification and agreed cuts

Start with docs/01-PRD.md, docs/03-Protocol-Specification.md and docs/09-Smart-Contract-Specification.md. **docs/23-Implementation-Amendment.md supersedes original quote blockhash-age enforcement and gas-based Pareto ranking.** Signed CF-1 type strings remain unchanged. The editable consolidated specification is deliverables/Caelivren-V1-Complete-PRD.md. Previously reviewed DOCX/PDF exports retain their original name and content in deliverables/archive/; they are historical specification editions, not current implementation reports.

Keep intent registration, output floors, pool/token bounds, exact-plan consent, current epochs and the intent settlement lock. Optional LLM remains deferred. Read docs/12-Sponsor-Integration.md before claiming eligibility.

## Governance boundary

Account owner/recovery powers remain upstream trust roots. The agent must not receive generic token transfer/approval or configuration permission. The custom executor is unaudited. Standard ERC-20 behavior and genuinely pinned upstream addresses are assumptions. Public testnet quotes are test-token information, not evidence of real economic prices.

## AI assistance

This implementation is AI-assisted. AI-ASSISTANCE.md records the actual scope and leaves human work unclaimed. Event submission requires meaningful human contributions and current organizer eligibility checks. No feedback form, public repo upload or event submission has been performed.

## Name and signing compatibility

The project was renamed from ConsentFrontier to **Caelivren** on 5 December 2026. Its Desktop directory and npm package now use Caelivren. The experimental ENS text-record namespace is `com.caelivren.*`; no project records were previously registered.

CF-1 retains EIP-712 domain name `ConsentFrontier`, version `1`, in both TypeScript and Solidity. This is a legacy signing identifier, not the displayed brand. Exact signed types, hashes, nonces and consent behavior have not changed. Any future domain migration requires explicit versioning and fresh cross-language vectors. Historical evidence and Git messages retain the name/path under which their checks actually ran.

## Separate test wallet

The user's existing real-funds address is read-only for this application and excluded from owner/broadcaster/recovery deployment roles. Create a separate user-controlled test-only account and use Ethereum Sepolia 11155111. The app blocks creation requests on all other networks, rechecks wallet selection, and validates the exact pinned factory/roles/zero-value calldata before requesting wallet confirmation. See docs/24-Wallet-and-Live-Setup.md. No faucet claim or user-wallet transaction has been performed by the agent.
