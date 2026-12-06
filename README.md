# Caelivren

Precise, plan-bound consent for autonomous settlement. An agent finds bounded settlement plans for a payment intent. Caelivren computes which authorities must consent to each plan, picks the plan needing the least additional consent, binds that consent to the exact plan, and settles it through a governed account. Everything else stays unchanged.

**Status (6 December 2026): verified on public Ethereum Sepolia with test assets.** A Bloxchain governed account, ENSv2 provider identity and a governed Uniswap v3 swap are each proven by mined transactions. Release readiness is **conditional**: see [Remaining gates](#remaining-gates). Nothing has run on mainnet, and no real funds were used.

## What is verified

All transactions are on Sepolia (11155111). Full matrix: [`evidence/P5-sponsor-matrix.md`](evidence/P5-sponsor-matrix.md). End-to-end and negative-test report: [`evidence/P4-e2e-report.md`](evidence/P4-e2e-report.md).

| Gate | Proof |
|---|---|
| Bloxchain governed account (official factory, SDK 2.0.2 / contracts 2.0.0) | account [`0xd23036Ce…494b`](https://sepolia.etherscan.io/address/0xd23036Ce512D177D03268aea8d35e1202B98494b); scoped guard and roles; allowed enroll [`0x6d11125a…2a5b`](https://sepolia.etherscan.io/tx/0x6d11125a048a4d13d43d32e76481ab769c5f70bea0b16353c7c787abb5ac2a5b) |
| Account-layer rejections (mined) | altered params [`0x6d7446e5…8713`](https://sepolia.etherscan.io/tx/0x6d7446e5c3d6fee34b75e43938c9e57abc7f229ee18cd2654ba2a8dab4658713); no broadcaster role [`0xfb2a44fe…0aa9`](https://sepolia.etherscan.io/tx/0xfb2a44fec1f8e8d672bd756d38c82c9dca0ebe7d808700808513dd8b76d90aa9); replay [`0xcb62913a…97ee`](https://sepolia.etherscan.io/tx/0xcb62913ad2c8d4dcfa0252223bace65c39a93e88a9148c6973fb1a66c42197ee) |
| ENSv2 identity | `caelivren-treasury.eth` → governed account; `caelivren-supplier.eth` → supplier `0x5988…25B2`, with `com.caelivren.endpoint` text. Resolution is block-pinned and fails closed. |
| Governed Uniswap settlement | [`0xa7010ef9…9141`](https://sepolia.etherscan.io/tx/0xa7010ef91535393fbdf137b16a613c2d578e735988b820ae5dc3f4ce7ae79141): 0.00015 WETH → 7.014287 USDC to the ENS-resolved supplier via the v3 0.30% pool, with one plan-bound Treasury consent. Replay is refused (`IntentInactive`). |
| Bootstrap permission revoked | [`0x426caa39…254a`](https://sepolia.etherscan.io/tx/0x426caa39169728585a050c274bdaa218fb54f25f0e587f6bb7addb793afa254a): `enroll` removed; a fresh enroll is refused with `NoPermission` |

The **Integration checks** view re-reads each gate from Sepolia when it loads (`/api/gates`). It shows "verified" only when the chain read agrees.

## Run

```sh
npm ci
npm run contracts:compile
npm run dev -- --port 3010
```

Open http://localhost:3010. Use this same origin for wallet sign-in.
- **Consent workspace** is a fixture: synthetic numbers, labelled SYNTHETIC/SIMULATED. No signatures and no transactions.
- **Integration checks** is live Sepolia: reads, plus wallet-approved setup and settlement panels 03–05. Panel 05 uses `/api/v1`: the server discovers plans, and each authority signs on `/consent/<planHash>` in its own wallet.
- **Intent lifecycle:** `/intents/<intentId>` shows plans, operations and the audit trail.

Public configuration: `.env.example`. Local configuration uses optional `SEPOLIA_RPC_URL`; non-loopback deployments also require a fixed HTTPS `CAELIVREN_ORIGIN` and persistent SQLite storage; deployed addresses are read from `evidence/` and `src/setup/public-config.ts`. No secrets are needed or stored.

## Public read-only live demo

[Open Caelivren live discovery](https://caelivren-supplier.pages.dev/). The free Pages demo resolves both ENSv2 names and the supplier endpoint from Sepolia, reads current policies and actual Uniswap quotes at a pinned block, and applies the same deterministic solver. Change the preview input and refresh to compare the exact exceptions. Recorded settlement, cancellation and rejected-account receipts are independently checked at finality. This is an unregistered prospective read-only flow with no wallet connection; the full wallet-enabled application and SQLite database run locally. The treasury name also publishes ENSIP-26 draft `agent-context` and `agent-endpoint[web]` records, [verified at finality](evidence/ENS-AGENT-VERIFY.json). The **AI planning agent** independently reads ENS, supplier terms, policy roots and fresh v3 quotes, then asks a real hosted model to recommend a deterministic eligible candidate. The model cannot submit or sign; its recommendation must satisfy the requested objective. Build the demo with `npm run build:public-demo`; deploy the five-file bundle on Cloudflare Pages with an `AI` Workers AI binding. See [public demo evidence](evidence/SPONSOR-ELIGIBILITY.md).

## Durable recovery (F5)

Run `npm run reconcile -- --once` for one read-only recovery pass, or `npm run reconcile` alongside the web server for 15-second polling. Use persistent disk for SQLite. The worker has no wallet, keys or submission path. API preparation also catches up before returning a request.

The default confirmation policy is Ethereum's `finalized` tag: a matching receipt first shows INCLUDED and becomes CONFIRMED only after its executor event is indexed through that target. `CAELIVREN_CONFIRMATIONS=1` is used explicitly by disposable-fork rehearsals; depth confirmations are labelled and are not consensus finality. The health response exposes the configured policy and latest durable checkpoint.

Reorgs mark removed events noncanonical, invalidate affected plans/consents, and replay from the last verified checkpoint. ORPHANED settlement operations require review; the server never resends transactions. A PREPARED operation also holds the intent lock, covering browser closure after broadcast. An unacknowledged preparation is released only once the confirmed chain passes its plan deadline with no settlement event. Same-key retries return the original result; competing keys cannot prepare another settlement for the intent.

Schema `CF-1-db-3` includes indexing, receipt, session and request-idempotency tables. Migration from either earlier supported schema first saves a consistent `.before-CF-1-db-3.sqlite` backup beside the database; unknown schema versions are refused. The restore/reconcile path is tested. Use `npm run db:backup` and `npm run db:restore` as documented in docs/16. Run `npx tsx scripts/rehearse-api.ts evidence/F5-recovery-rehearsal.json --recovery` for the fork-only browser-gap/restart/reorg proof.

## Wallet sessions and API access (F6)

Use the sign-in bar for live API actions. This is an off-chain EIP-4361 login, separate from a plan consent or transaction approval. Sign in again after switching wallet roles. Public registered-plan reads stay available; unregistered drafts are participant-only. Login never authorizes the server to sign or submit a transaction.

Mutations enforce current account membership or policy authority, Origin/CSRF checks, session-scoped UUID idempotency, shared rate limits and a 128 KiB JSON limit. Production HTTPS cookies are Secure and HttpOnly; no session token is stored in browser storage. The protocol still independently verifies every authority and bound on chain.

`POST /api/v1/intents` prepares registration only. `GET /api/v1/intents/<id>/candidates` exports bounded candidate diagnostics and frozen evidence with signatures redacted. OpenAPI and docs/08 describe the implementation. `evidence/F6-http-rehearsal.json` records the authenticated production-build flow against a disposable fork, using throwaway sign-in keys and a fork-only API participant role.

## Clean-install verification (F7)

The working tree has passed a fresh lockfile install and all checks on macOS arm64 under Node 26.7.0 and the declared minimum Node 22.14.0. `.nvmrc` pins the primary verified runtime. The minimum runtime was downloaded from nodejs.org and SHA-256 checked; your installed Node was not changed.

Run `npm run check` in a normal checkout. `npm run reproduce` exports the current public source into an ignored `.tooling/repro-*` folder, installs dependencies from the lockfile and runs compilation, tests, typecheck, parity and build. It does not reuse node_modules, copy private environment files, commit or push. `-- --node /absolute/path/to/node` selects another runtime. Reports identify the exact source snapshot and local log. Verification requires at least 1.5 GB free space and removes generated dependencies/builds from each disposable export afterward, retaining source, manifests and logs. These checks verify the current working tree; a new Git checkout receives the changes only after they are committed.

Pinned Foundry native binaries are resolved directly because npm 10 can omit top-level command links. This was caught and fixed by the minimum-runtime check. Other operating systems have not been validated in this session.

## Wallet roles (live panels)

Use separate MetaMask test accounts on Sepolia. Never use a real-funds wallet: the app blocks the known one.

| Role | Address | Does |
|---|---|---|
| Owner (Caelivren Test) | `0x6A1e…493f` | Deploys and funds; signs governed meta-transactions (EIP-712) |
| Broadcaster | `0x6E99…2dE6` | Submits signed meta-transactions to the account |
| Treasury signer | `0x5456…2eD3` | Signs the plan-bound ConsentDelta |
| Supplier / Security signers | `0x5988…25B2` / `0x38Db…38Ed` | Policy authorities |

When submitting as broadcaster:
- In MetaMask, untick **Added protection**. It reroutes the transaction through a DelegationManager and drops the gas limit.
- Set the gas limit to 70,000,000.

## Reproduce

1. **Checks:**
   ```sh
   npm test && npm run typecheck && npm run test:contracts && npm run test:parity && npm run build
   ```
   Expected after F6: 149 unit tests, 34 Foundry tests, 16 parity assertions, clean build.
2. **Live read-only proofs (send nothing):**
   - `npx tsx scripts/check-live-refusals.ts evidence/live-refusals-recheck.json` → 10/10.
   - `npx tsx scripts/verify-ens.ts evidence/ensv2-resolution-recheck.json`
   - `npx tsx scripts/check-revocation-state.ts current`
   - `npm run verify:manifest -- published https://caelivren-supplier.pages.dev/manifest.json` (finalized ENS endpoint → public supplier manifest)
3. **Local fork rehearsals (not public evidence):**
   - `npx tsx scripts/rehearse-swap.ts`
   - `npx tsx scripts/rehearse-revocation.ts`
   - `npx tsx scripts/rehearse-api.ts` (`/api/v1` flow, including an ENS endpoint change)
   - `npm run build && npx tsx scripts/rehearse-http.ts` (multi-party consent over HTTP against `next start`; add `--hold` to keep it up and open the printed pages)
4. **Live run:** Integration checks → panel 05 → **Start a new intent**, then steps 1–6. This makes new Sepolia writes and needs test ETH.
5. **Demo:** [`DEMO.md`](DEMO.md).

## Sponsor verification tools

The hosted page independently displays ENS agent text records, actual Uniswap pool active liquidity/tick, and the live Bloxchain selector-level permission matrix. External clients can call read-only MCP at `https://caelivren-supplier.pages.dev/mcp` (compatibility revision 2025-11-25), with `discover_and_plan` and `inspect_governance` tools. See [enhancement evidence](evidence/SPONSOR-ENHANCEMENTS.md), [MCP dispatch](src/public-demo/mcp.ts), [Bloxchain audit](src/public-demo/governance.ts), and [public worker](src/public-demo/worker.ts). No tool signs or executes transactions.

## Product expansion

Use a supported payment sentence in the public preview, review it, and transfer advisory JSON to the local governed workspace. The local app now provides editable hard bounds, simulated policy changes, authenticated ENS lookup, bounded amount/route optimization, account-scoped business records, receipt verification and recurring review schedules. See the [eight-priority acceptance matrix](evidence/PRODUCT-EXPANSION-ACCEPTANCE.md) for exact scope and remaining gates. No unattended signing or transactions.

## Repository navigation

See [Repository guide](docs/25-Repository-Guide.md) for the architecture, responsibilities, running instructions and evidence map. See [product polish and verification](evidence/PRODUCT-POLISH.md) for the latest UX, functional and regression results.

## Code pointers

- Enforcement:
  - [`contracts/src/ConsentExecutor.sol`](contracts/src/ConsentExecutor.sol): `registerIntent` :115, `settle` :177, `_check` (hard constraints, pools, quote, policy epochs) :222, `_verify` (plan-bound delta, window, nonce, signer) :315.
  - Policies: [`contracts/src/PolicyRegistry.sol`](contracts/src/PolicyRegistry.sol).
- Solver and plans:
  - [`src/protocol/solver.ts`](src/protocol/solver.ts) `solve` :40.
  - [`src/swap/live.ts`](src/swap/live.ts): `candidates` (pinned-block Uniswap quotes) :49, `select` :65, `deltaFor` :71.
- Bloxchain: [`src/setup/governed.ts`](src/setup/governed.ts): `guardRequest` :46, `roleRequest` :51, `revokeRequest` :58, `callRequest` :74, `simulateGovernedCall` :142.
- ENS:
  - [`src/ens/resolve.ts`](src/ens/resolve.ts): `checkEndpoint` :20, `resolveProvider` :28.
  - Supplier recipient chosen from ENS: [`src/components/GovernedSwap.tsx`](src/components/GovernedSwap.tsx).
- **Uniswap v3:** [official contract addresses](src/swap/deployments.ts#L3-L9), [factory pool discovery](src/swap/live.ts#L35-L39), [pinned QuoterV2 simulation and construction](src/swap/live.ts#L49-L63), [SwapRouter02 call and measured balances](contracts/src/ConsentExecutor.sol#L198-L219), [pool and quote validation](contracts/src/ConsentExecutor.sol#L245-L266). [Actual settlement](https://sepolia.etherscan.io/tx/0xa7010ef91535393fbdf137b16a613c2d578e735988b820ae5dc3f4ce7ae79141).
- **AI agent:** [worker orchestration](src/public-demo/worker.ts), [bounded model input/output gate](src/public-demo/agent.ts), [adversarial tests](tests/public-agent.test.ts).
- **Sponsor audit:** [qualification requirements, contract addresses and transaction evidence](evidence/SPONSOR-TECHNICAL-AUDIT.md).
- Tests: [`contracts/test/ConsentExecutor.t.sol`](contracts/test/ConsentExecutor.t.sol), [`tests/`](tests/).

## Security limitations

- Contracts are **unaudited**. Testnet tokens only. The account owner and recovery remain trusted roots.
- The demo uses **one person for every role**. Both ENS names are owned by the project owner, so the supplier is not an independent identity. Resolver provenance has not been independently verified.
- The supplier endpoint resolves to the [public HTTPS manifest](https://caelivren-supplier.pages.dev/manifest.json) on Cloudflare Pages. Production-mode discovery was verified against the finalized ENS update. The full wallet-enabled application and SQLite remain local; a free public read-only demo is available. Public endpoint fetches enforce HTTPS, public addresses and pinned DNS (`src/ens/manifest.ts`).
- The Bloxchain whitelist fixes the target of `WETH.approve`, not its spender or amount. The executor enforces the plan bounds.
- `registerIntent`, `approve` and `settle` stay granted to the owner and broadcaster for the demo. Revoking them (R2) is planned for after the demo.
- The consent frontier is bounded: two pool-fee candidates at one amount. No global optimum is claimed. AI rationales are advisory and may be incorrect; the model cannot create or authorize a transaction. Hosted free inference has a quota and may be unavailable.
- Some refusals are proven by `eth_call` against the deployed contract, not by mined failures; `evidence/P4-e2e-report.md` labels each layer.
- Signer pause/rotation revocation is unit-tested only.

## Remaining gates

These need the user and are not done:
- public repository visibility following privacy review (MIT license is included);
- full wallet-enabled hosted application (deferred); public read-only demo is available;
- 2–4 minute demo video with human narration;
- Bloxchain Builder and Uniswap Developer feedback forms;
- recheck of the current rules and track on the Hacker Dashboard.

The recorded deadline is 6 December 2026, 12:00 EST.

## Specification, signing name and AI assistance

- **Specs:** `docs/` and `deliverables/`. `docs/23-Implementation-Amendment.md` supersedes quote blockhash-age enforcement and gas-based ranking.
- **Signing name:** CF-1 keeps the EIP-712 domain `ConsentFrontier` v1 (the legacy name; the product was renamed Caelivren on 5 December 2026). Signed types are unchanged.
- **AI assistance:** this work is AI-assisted. [`AI-ASSISTANCE.md`](AI-ASSISTANCE.md) records the agent's scope and the user's actual contributions per phase. Sponsor feedback: [`FEEDBACK.md`](FEEDBACK.md).

## Dependency advisory check

The 5 December 2026 npm advisory check is clean after overriding the compiler's `tmp` helper from 0.2.6 to patched 0.2.7. Solidity remains pinned at 0.8.39; signing types and protocol version are unchanged. The [maintainer advisory](https://github.com/raszi/node-tmp/security/advisories/GHSA-7c78-jf6q-g5cm) identifies the affected helper and patched release. Before/after machine results are in evidence/F7-dependency-audit-before.json and evidence/F7-dependency-audit.json. This is a dependency advisory check, not an independent contract or application security audit.

## License

Caelivren project-owned source and documentation are distributed under the [MIT License](LICENSE), copyright 2026 Akshay Wesley Kothapalli. Third-party dependencies retain their own licenses and notices. The installed Bloxchain libraries declare MPL-2.0; OpenZeppelin, Next.js, React, viem and Zod declare MIT.
