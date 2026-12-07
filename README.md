<div align="center">
  <img src="public/brand/wordmark.svg" alt="Cælivren" width="280" />
  <h3>Move money. Stay in control.</h3>
  <p>Consent-aware supplier payments with verifiable identities, live market quotes, and governed on-chain execution.</p>
  <p><a href="https://caelivren-supplier.pages.dev/"><strong>Live read-only demo</strong></a> · <a href="#run-locally">Run locally</a> · <a href="#verified-on-sepolia">Transaction evidence</a> · <a href="LICENSE">MIT License</a></p>
  <img src="public/images/hero-sakura.jpg" alt="Cælivren illustrated spring landscape" width="100%" />
</div>

## Overview

Cælivren is a payment workspace for teams and AI agents that need to pay suppliers without giving an agent unrestricted control of treasury funds.

A payment starts with an exact amount and a supplier identity, such as `caelivren-supplier.eth`. The workspace resolves the supplier's published terms, compares live Uniswap routes, determines which policy exceptions each route needs, and prepares one bounded payment. The applicable authorities review and sign that specific plan before a Bloxchain-governed account can execute it.

**Ethereum Sepolia only.** The deployed contracts are unaudited, the hosted demo is read-only, and no real funds are used. AI recommendations never authorize or submit transactions.

## What you can do

| Capability | Description |
| --- | --- |
| Supplier discovery | Resolve ENSv2 names, validate public HTTPS manifests, and inspect agent capabilities. |
| Payment planning | Compare pinned Uniswap v3 quotes and choose a nondominated route requiring the fewest eligible policy exceptions. |
| Governed payments | Register fixed bounds, collect exact-plan consent, simulate, settle or cancel, and reconcile receipt events. |
| Treasury management | Onboard and select separate Bloxchain governed accounts; inspect scoped permissions and policy authorities. |
| Invoices and schedules | Track invoices, bind reviewed payment intents and generate distinct recurring review items. Each occurrence requires fresh authorization. |
| Advisory agent | Use a hosted model to recommend only a deterministically eligible candidate; optionally copy the proposal to the local workspace. |

## Integration stack

| Integration | Actual usage | Implementation |
| --- | --- | --- |
| <img src="public/brands/ens.svg" alt="ENS" width="25"/> ENSv2 | Supplier discovery, treasury identity, manifest record and agent endpoint/context resolution | [ENS adapter](src/ens/) |
| <img src="public/brands/uniswap.svg" alt="Uniswap" width="25"/> Uniswap v3 | Factory pool lookup, QuoterV2 simulations, route comparison and SwapRouter02 execution | [Swap module](src/swap/) · [executor](contracts/src/ConsentExecutor.sol) |
| <img src="public/brands/bloxchain.svg" alt="Bloxchain" width="25"/> Bloxchain | Official BasicAccount clones, selector-level guard and role permissions, owner-signed requests and broadcaster execution | [Governance adapters](src/setup/) |
| Workers AI and MCP | Public read-only advisory planner and externally discoverable tools | [Public agent](src/public-demo/agent.ts) · [MCP service](src/public-demo/mcp.ts) |

## How it works

```mermaid
flowchart LR
  I[Payment intent] --> D[ENS discovery]
  D --> Q[Uniswap quotes]
  Q --> P[Deterministic policy solver]
  P --> C[Exact plan and required consent]
  C --> W[Independent wallet approvals]
  W --> B[Bloxchain governed account]
  B --> X[ConsentExecutor]
  X --> R[Settlement or rejection receipt]
```

1. **Discover:** Resolve the supplier and validate the published payment terms.
2. **Plan:** Compare current pool quotes under immutable amount, recipient, output, fee and deadline bounds.
3. **Authorize:** Determine the specific policy exceptions and collect the required EIP-712 signatures.
4. **Settle:** Submit the exact call through the governed account. Validate live policy epochs, signature scope, replay keys and measured output.
5. **Verify:** Reconcile finalized receipts and Bloxchain inner execution status. An outer success receipt alone is insufficient.

## Verified on Sepolia

Public transaction evidence is distinct from disposable local fork rehearsals.

| Public outcome | Evidence |
| --- | --- |
| Original governed treasury | [Official Bloxchain account](https://sepolia.etherscan.io/address/0xd23036Ce512D177D03268aea8d35e1202B98494b) |
| Governed Uniswap settlement | [0.00015 WETH → 7.014287 test USDC](https://sepolia.etherscan.io/tx/0xa7010ef91535393fbdf137b16a613c2d578e735988b820ae5dc3f4ce7ae79141) |
| Unauthorized broadcaster rejected | [Reverted transaction](https://sepolia.etherscan.io/tx/0xfb2a44fec1f8e8d672bd756d38c82c9dca0ebe7d808700808513dd8b76d90aa9) |
| Bootstrap enrollment removed | [Revocation receipt](https://sepolia.etherscan.io/tx/0x426caa39169728585a050c274bdaa218fb54f25f0e587f6bb7addb793afa254a) |
| Intent cancelled | [Finalized cancellation](https://sepolia.etherscan.io/tx/0xcd92112c617c03165ce6182a333eda2ce33538664b21da570fc31cd59cef1a65) |
| ENS supplier endpoint | [Finalized record update](https://sepolia.etherscan.io/tx/0x7a74ce9788a07e054b42f66e1027a8a2f549ec4f92447be612350a6bef0044c7) · [Manifest](https://caelivren-supplier.pages.dev/manifest.json) |
| ENS agent identity | [Finalized agent record evidence](evidence/ENS-AGENT-VERIFY.json) |
| Second treasury | [Verified onboarding and permissions](evidence/SECOND-TREASURY-STAGE-READY.json) |

Invoice settlement, recurring review and dedicated broadcaster rotation were additionally exercised on a disposable Sepolia fork. These are not new public payments. The public relay replacement request was verified, but final replacement and funding are not claimed complete. See the [acceptance evidence](evidence/PRODUCT-EXPANSION-ACCEPTANCE.md) and [integration audit](evidence/SPONSOR-TECHNICAL-AUDIT.md).

## Run locally

**Requirements:** Node.js 22.14 or later, npm, and a separate Sepolia test wallet for optional live actions.

```bash
git clone https://github.com/akshaywesleykothapalli/caelivren.git
cd caelivren
npm ci
npm run contracts:compile
CAELIVREN_ORIGIN=http://localhost:3010 npm run dev -- --port 3010
```

Visit [localhost:3010](http://localhost:3010). The landing page, sign-in and workspace are available from the header. The consent sandbox uses explicitly labelled synthetic data; live reads and wallet approval are separate.

For a production-style local build:

```bash
npm run build
CAELIVREN_ORIGIN=http://localhost:3010 npm run start -- --port 3010
```

Configuration is documented in [`.env.example`](.env.example). Use the exact configured browser origin with wallet sign-in. Persistent SQLite data and private RPC credentials are local and ignored by Git. Never enter or export a real wallet's seed phrase or private key.

### Public demo

[caelivren-supplier.pages.dev](https://caelivren-supplier.pages.dev/) resolves live ENS records, compares real Sepolia quotes, displays current Bloxchain permissions and verifies historical receipts. The public application is deliberately unable to request wallet access, sign or submit transactions.

```bash
npm run build:public-demo
```

This produces an ignored `.tooling/public-demo.zip` for Cloudflare Pages. The public planning model requires a Workers AI binding. The full authenticated workspace and SQLite database run locally. Read-only MCP tools are available at [`/mcp`](https://caelivren-supplier.pages.dev/mcp), with `discover_and_plan` and `inspect_governance`.

## Repository structure

```text
app/          Next.js pages and API routes
src/          UI, deterministic protocol, adapters and server
contracts/    Solidity registry, executor and contract tests
spec/         Machine-readable API, signing and database schemas
scripts/      Build, verification and reproducible test tooling
evidence/     Sepolia receipts and clearly labelled fork results
docs/         Core architecture, protocol and security references
public/       Brand, illustrations and licensed font assets
deliverables/ Supplier manifest used by the public demo
tests/        Application and integration tests
```

## Validation

```bash
npm test
npm run typecheck
npm run test:contracts
npm run test:parity
npm run build
npm run audit:dependencies
```

**Latest verified run (7 December 2026):** 192 application tests, 34 Solidity tests, 16 signing-parity assertions, successful production build, and zero reported npm dependency vulnerabilities. This is not an independent security audit.

The application test suite covers schema/authentication, intent and consent lifecycle, deterministic planning, supplier validation, relay restrictions and invoice recurrence. Solidity tests exercise exact-plan signatures, hard economic bounds, policy epochs, replay protection and atomic failure. The public demo bundle is separately buildable; no test requires real funds.

## Security and limitations

- **Unaudited, testnet only.** The account owner and recovery remain trusted roots.
- ENS discovery is untrusted input, not an authorization grant; production endpoint validation requires HTTPS and rejects private addresses.
- Consent is plan-specific, epoch-bound, time-limited and nonce-protected. The executor checks actual token output.
- The route frontier is bounded to supported candidates; no global optimality is claimed.
- The optional local relay accepts only narrowly scoped, reviewed requests. It does not hold independent authority keys or sign for the owner. Public relay activation remains unconfirmed.
- The demo reuses project-controlled test identities; it does not prove independent supplier ownership.
- No public mainnet deployment, real funds, autonomous signing, or externally audited production readiness is claimed.

See [security model](docs/10-Security-Threat-Model.md), [protocol specification](docs/03-Protocol-Specification.md), [contract specification](docs/09-Smart-Contract-Specification.md), [signing amendment](docs/23-Implementation-Amendment.md) and [local relay](docs/28-Local-Testnet-Relay.md). The compatibility EIP-712 domain remains `ConsentFrontier` v1.

## License

MIT © 2026 **Akshay Wesley Kothapalli**. See [LICENSE](LICENSE). Third-party packages, font licenses, and [integration marks](public/brands/NOTICE.md) retain their own terms. This project was developed with AI-assisted tooling; all verification claims distinguish observed public receipts from local tests.
