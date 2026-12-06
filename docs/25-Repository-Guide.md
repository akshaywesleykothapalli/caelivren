# Caelivren repository guide

The project has two distinct application surfaces. Both use the CF-1 deterministic protocol. Neither implies that a prospective quote constitutes an authorized transaction.

| Folder | Responsibility |
|---|---|
| app/ | Next.js local full workspace, authenticated API routes, intent and consent pages |
| src/components/ | Local UI: Dashboard, wallet session, ENS identity, governed setup, swap and cancellation, consent review and lifecycle |
| src/client/ | Browser-safe local API client |
| src/public-demo/ | Public read-only workspace, hosted AI planning and MCP, manifest verification and Bloxchain role audit |
| src/ens/ | ENSv2 resolution and production supplier manifest validation |
| src/swap/ | Shared Uniswap deployment constants, pinned pool discovery, quotes, deterministic plan construction |
| src/protocol/ | Protocol types, hashing, deterministic solver, fixture views |
| src/setup/ and src/wallet/ | Public test configuration, account guard and role workflows, test-wallet isolation |
| src/server/ | Auth, validation, durable SQLite and lifecycle/reconciliation logic |
| contracts/src/ | On-chain executor, registry and canonical types |
| tests/ and contracts/test/ | Unit, integration and Solidity invariant tests |
| scripts/ | Checked operational/rehearsal tools, read-only verification, build and release tooling |
| evidence/ | Dated evidence, receipts, audits and progress. Historical records are intentionally preserved |
| docs/ and spec/ | Architecture, protocol specifications, decisions and requirements |
| deliverables/ | Public supplier manifest and specification assets |

## Start and verify

```sh
npm ci
npm run contracts:compile
npm run dev -- --port 3010
npm test
npm run typecheck
npm run test:contracts
npm run test:parity
npm run build
npm run build:public-demo
```

For local authenticated APIs, use the exact browser origin (`CAELIVREN_ORIGIN=http://localhost:3010` if accessing localhost:3010). Never store real funds or wallet secrets in the repository. For a local production build, start via `npm run start -- --port 3010`. Do not repeat historical setup or funding just because a bootstrapping control is visible; refresh live status before considering wallet actions.

Public demo: https://caelivren-supplier.pages.dev/ (read-only, live Sepolia). Build creates `.tooling/public-demo.zip`, containing only HTML, CSS, browser bundle, worker and public manifest. Deploy with Cloudflare Pages Direct Upload, preserve AI binding and manifest URL. The full wallet-enabled server/SQLite are not publicly hosted.

## Evidence map

- [Current sponsor integration](../evidence/SPONSOR-TECHNICAL-AUDIT.md)
- [Sponsor integration depth](../evidence/SPONSOR-ENHANCEMENTS.md)
- [Finalized ENS record](../evidence/ENS-AGENT-VERIFY.json)
- [Product polish](../evidence/PRODUCT-POLISH.md)
- [Progress](../PROGRESS.md)
- [Root README](../README.md)

Generated artifacts (.next, out, cache, .tooling), dependency folders, SQLite runtime data and credentials are ignored. Do not move protocol, API or evidence files solely to change naming: import paths, scripts and provenance depend on them.
