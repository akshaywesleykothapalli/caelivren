# Technical stack, setup and version verification

## Decisions

| Layer | Selection | Rationale / version rule |
| --- | --- | --- |
| Web/API | Next.js App Router, React, TypeScript strict | One process; pin supported compatible versions after package checks |
| Styling | Tailwind CSS; simple cards/tables | React Flow optional, not needed for correctness |
| Chain client | viem | Shared EIP-712/ABI utilities; ENSv2-compatible version required |
| Governance | @bloxchain/sdk and @bloxchain/contracts | Match SDK, ABIs and deployed release; latest public versions required by target challenge |
| Contracts | Solidity and OpenZeppelin SafeERC20/ECDSA/ReentrancyGuard | Pin exact compiler and library tag; no upgradeable executor in V1 |
| Tests | Foundry; Vitest for TypeScript; Playwright for user flow | Property testing and cross-language hash agreement |
| Storage | SQLite, one writer | Optional for pure fixture mode; persistent storage needed for hosted recovery |
| Solver | TypeScript bounded enumeration | No Gurobi installation, solver server or LLM needed for exact bounded evaluation |
| Settlement | Uniswap v3 QuoterV2 + SwapRouter02 | Single-pool exactInputSingle; direct AMM integration is V1 |
| Identity | ENSv2 via supported viem resolver | Sepolia registered names and live records |
| Optional AI | Tool-calling API model or local Ollama | Proposal/explanation only; deterministic verifier stays authoritative |

Current [Next.js installation](https://nextjs.org/docs/app/getting-started/installation) and [version-16 upgrade guidance](https://nextjs.org/docs/app/guides/upgrading/version-16) specify Node >=20.9 and TypeScript >=5.1 for that major. This is a compatibility floor, not proof that Next 16 is today's latest or most secure release. Select a currently supported patched version at bootstrap and record it.

[ENS readiness guidance](https://docs.ens.domains/web/ensv2-readiness/) lists viem >=2.35.0 for ENSv2. Use at least that floor and verify live resolution. Do not pin a stale resolver implementation address; use the library's canonical Universal Resolver configuration ([tutorial](https://docs.ens.domains/ensv2/tutorial-app-developers/)).

[Bloxchain developer guidance](https://particlecs.com/developers/) requires SDK, ABIs and bytecode from the same tagged release. Catalog version and npm package semver need not be identical strings. Prove compatibility from the release mapping, never infer it from a matching digit.

## What was actually checked here

The documentation environment reported Node v22.14.0, Python 3.14.3 and a bundled pnpm executable. `forge` was not found on the current PATH. No application dependencies were installed. Outbound registry/raw-GitHub fetches from the terminal failed DNS resolution; exact latest npm versions, package engines and lockfile compatibility remain UNVERIFIED. Web-accessed official documentation was checked separately. Do not confuse the document-authoring runtime with the future app runtime.

## Bootstrap commands to run during implementation

Run in a new implementation checkout or this project's subdirectory after selecting package versions. These commands are instructions; they have not been run successfully for the application.

```sh
node --version
pnpm --version
pnpm view next version engines --json
pnpm view react version --json
pnpm view typescript version --json
pnpm view viem version --json
pnpm view @bloxchain/sdk version peerDependencies engines --json
pnpm view @bloxchain/contracts version --json
forge --version
cast --version
anvil --version
```

Install Foundry following its [official installer documentation](https://github.com/foundry-rs/foundry/blob/master/foundryup/README.md); inspect the installer and keep its version/attestation records. Do not prescribe a guessed Foundry version. Resolve compiler compatibility from the selected Bloxchain/OpenZeppelin sources, then pin solc in foundry.toml. Candidate compiler family is Solidity 0.8.x; exact patch remains a release gate.

After creating package.json and workspace definitions, install exact selected versions (`pnpm add --save-exact ...`), commit pnpm-lock.yaml, set packageManager to exact pnpm version and record Node in .node-version. Add scripts: dev, build, typecheck, lint, test, test:e2e, preflight and evidence:export. Do not claim `pnpm dev` currently works in this documentation-only directory.

Required implementation verification sequence:

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
forge build
forge test
pnpm build
pnpm test:e2e
```

Run Foundry from contracts/ or configure the workspace root accordingly. Pin dependency tags and commit submodule SHAs if using forge install. Review licenses of reused code; do not assume sponsor examples are production audited.

## Environment contract

```dotenv
APP_MODE=fixture
NEXT_PUBLIC_CHAIN_ID=11155111
SEPOLIA_RPC_URL=
CONSENT_EXECUTOR_ADDRESS=
POLICY_REGISTRY_ADDRESS=
BLOXCHAIN_ACCOUNT_ADDRESS=
UNISWAP_V3_FACTORY=
UNISWAP_QUOTER_V2=
UNISWAP_SWAP_ROUTER_02=
SUPPLIER_ENS_NAME=
BUYER_ENS_NAME=
DATABASE_URL=file:./data/consentfrontier.sqlite
LLM_MODE=off
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=
```

Addresses must come from verified deployment records and then actual chain reads. Public variables may contain chain IDs/addresses, never credentials. Wallet users sign in their own wallets. A disposable deployment wallet may use an interactive keystore locally; no private key goes into NEXT_PUBLIC variables. Uniswap Trading API credentials are not required for the direct-v3 MVP; add a server-only key only if implementing its stretch adapter.

## MacBook Air M4 16GB

Run web, local Anvil and browser first; avoid simultaneous heavy model downloads/builds. Optional local-model starting budget: one quantized 3B-4B instruction model, context <=4,096, one request at a time, 30-second timeout, output <=1,024 tokens. This is a proposed resource budget, not a benchmark. Verify tool-calling/schema performance on the exact model. [Ollama's quickstart](https://github.com/ollama/ollama/blob/main/docs/quickstart.mdx) supports macOS and recommends available memory; it does not establish our app's latency. If memory pressure or invalid tool responses persist, leave LLM_MODE=off and retain deterministic discovery.

Complete templates/VERSIONS-AND-DEPLOYMENTS.md before claiming reproducibility.
