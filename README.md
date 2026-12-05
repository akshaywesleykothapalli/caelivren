# Caelivren

Precise, plan-bound consent for autonomous settlement. An agent finds bounded settlement plans for a payment intent. Caelivren computes which authorities must consent to each plan, picks the plan needing the least additional consent, binds that consent to the exact plan, and settles it through a governed account. Everything else stays unchanged.

**Status (5 December 2026): verified on public Ethereum Sepolia with test assets.** A Bloxchain governed account, ENSv2 provider identity and a governed Uniswap v3 swap are each proven by mined transactions. Release readiness is **conditional**: see [Remaining gates](#remaining-gates). Nothing has run on mainnet, and no real funds were used.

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

Open http://127.0.0.1:3010.
- **Consent workspace** is a fixture: synthetic numbers, labelled SYNTHETIC/SIMULATED. No signatures and no transactions.
- **Integration checks** is live Sepolia: reads, plus wallet-approved setup and settlement panels 03–05. Panel 05 uses `/api/v1`: the server discovers plans, and each authority signs on `/consent/<planHash>` in its own wallet.
- **Intent lifecycle:** `/intents/<intentId>` shows plans, operations and the audit trail.

Public configuration: `.env.example`. Only `SEPOLIA_RPC_URL` is optional; deployed addresses are read from `evidence/` and `src/setup/public-config.ts`. No secrets are needed or stored.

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
   Expected: 85 unit tests, 34 Foundry tests, 16 parity assertions, clean build.
2. **Live read-only proofs (send nothing):**
   - `npx tsx scripts/check-live-refusals.ts evidence/live-refusals-recheck.json` → 10/10.
   - `npx tsx scripts/verify-ens.ts evidence/ensv2-resolution-recheck.json`
   - `npx tsx scripts/check-revocation-state.ts current`
   - `npx tsx scripts/check-manifest.ts` (ENS endpoint → supplier manifest; needs the dev server on :3010 while the record is local)
3. **Local fork rehearsals (not public evidence):**
   - `npx tsx scripts/rehearse-swap.ts`
   - `npx tsx scripts/rehearse-revocation.ts`
   - `npx tsx scripts/rehearse-api.ts` (`/api/v1` flow, including an ENS endpoint change)
   - `npm run build && npx tsx scripts/rehearse-http.ts` (multi-party consent over HTTP against `next start`; add `--hold` to keep it up and open the printed pages)
4. **Live run:** Integration checks → panel 05 → **Start a new intent**, then steps 1–6. This makes new Sepolia writes and needs test ETH.
5. **Demo:** [`DEMO.md`](DEMO.md).

## Code pointers

- Enforcement:
  - [`contracts/src/ConsentExecutor.sol`](contracts/src/ConsentExecutor.sol): `registerIntent` :115, `settle` :177, `_check` (hard constraints, pools, quote, policy epochs) :222, `_verify` (plan-bound delta, window, nonce, signer) :315.
  - Policies: [`contracts/src/PolicyRegistry.sol`](contracts/src/PolicyRegistry.sol).
- Solver and plans:
  - [`src/protocol/solver.ts`](src/protocol/solver.ts) `solve` :40.
  - [`src/swap/live.ts`](src/swap/live.ts): `candidates` (pinned-block Uniswap quotes) :49, `select` :65, `deltaFor` :71.
- Bloxchain: [`src/setup/governed.ts`](src/setup/governed.ts): `guardRequest` :40, `roleRequest` :45, `revokeRequest` :52, `callRequest` :68, `simulateGovernedCall` :136.
- ENS:
  - [`src/ens/resolve.ts`](src/ens/resolve.ts): `checkEndpoint` :20, `resolveProvider` :28.
  - Supplier recipient chosen from ENS: [`src/components/GovernedSwap.tsx`](src/components/GovernedSwap.tsx).
- Uniswap: SwapRouter02 call inside `settle`; factory, pool and QuoterV2 reads in `src/swap/live.ts`.
- Tests: [`contracts/test/ConsentExecutor.t.sol`](contracts/test/ConsentExecutor.t.sol), [`tests/`](tests/).

## Security limitations

- Contracts are **unaudited**. Testnet tokens only. The account owner and recovery remain trusted roots.
- The demo uses **one person for every role**. Both ENS names are owned by the project owner, so the supplier is not an independent identity. Resolver provenance has not been independently verified.
- The supplier endpoint record is a **localhost URL**. There is no hosted live demo yet. Discovery fetches that manifest only in local mode (`CAELIVREN_LOCAL_ENDPOINTS`; off by default in production). Public endpoints must be https on public addresses (`src/ens/manifest.ts`).
- The Bloxchain whitelist fixes the target of `WETH.approve`, not its spender or amount. The executor enforces the plan bounds.
- `registerIntent`, `approve` and `settle` stay granted to the owner and broadcaster for the demo. Revoking them (R2) is planned for after the demo.
- The consent frontier is bounded: two pool-fee candidates at one amount. No global optimum is claimed.
- Some refusals are proven by `eth_call` against the deployed contract, not by mined failures; `evidence/P4-e2e-report.md` labels each layer.
- Signer pause/rotation revocation is unit-tested only.

## Remaining gates

These need the user and are not done:
- public repository and license;
- hosted live URL;
- 2–4 minute demo video with human narration;
- Bloxchain Builder and Uniswap Developer feedback forms;
- recheck of the current rules and track on the Hacker Dashboard.

The recorded deadline is 6 December 2026, 12:00 EST.

## Specification, signing name and AI assistance

- **Specs:** `docs/` and `deliverables/`. `docs/23-Implementation-Amendment.md` supersedes quote blockhash-age enforcement and gas-based ranking.
- **Signing name:** CF-1 keeps the EIP-712 domain `ConsentFrontier` v1 (the legacy name; the product was renamed Caelivren on 5 December 2026). Signed types are unchanged.
- **AI assistance:** this work is AI-assisted. [`AI-ASSISTANCE.md`](AI-ASSISTANCE.md) records the agent's scope and the user's actual contributions per phase. Sponsor feedback: [`FEEDBACK.md`](FEEDBACK.md).
