# Chain and deployment plan

## Selected chain and verified source support

Ethereum Sepolia, chainId 11155111, is the V1 target. Official support is source-level verified; RPC execution is NOT verified.

| Integration | Official evidence checked | Interpretation |
| --- | --- | --- |
| Bloxchain | [Official deployment catalog](https://github.com/PracticalParticle/Bloxchain-Protocol/blob/main/official-deployed-addresses.json) lists Sepolia as official under createx-v1.1.0; catalog updated 2 December 2026 | Fetch pinned current catalog and verify code before use; main-branch address is not a tested release pin |
| ENSv2 | [App developer tutorial](https://docs.ens.domains/ensv2/tutorial-app-developers/) and [deployments](https://docs.ens.domains/learn/deployments/) describe Sepolia testing | Use ENSv2, not legacy Sepolia registry; verify actual registered names |
| Uniswap v3 | [Ethereum deployments](https://developers.uniswap.org/docs/protocols/v3/deployments/v3-ethereum-deployments) lists Sepolia SwapRouter02 | Single-pool v3 is the MVP adapter; pool liquidity not guaranteed |
| Uniswap Trading API | [Supported chains](https://developers.uniswap.org/docs/trading/swapping-api/supported-chains) lists Sepolia | Optional adapter only; does not imply all token pairs quote |

Reference-only addresses read from official documentation: v3 SwapRouter02 0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E. Bloxchain catalog BasicFactory 0xd0b7fb73518a6f02a06213c909ecb9f410c48da8; BasicAccount template 0xcd82b509a099b69e612ebc8c20bbe9f900b17402. The template is NOT your treasury account. Do not fund it. Re-fetch official catalog/release and verify actual chain code before configuration.

The same Bloxchain catalog records a Sepolia-specific high transaction-gas overlay for account creation (100,000,000 send/max in the retrieved row). Treat it as a deployment risk and confirm against the exact current release and RPC, not an assumed gas estimate. Catalog may change. No gas value here was measured by this project.

Optional Trading API currently documents Universal Router 2.1.2 for Sepolia (0x7E4f6c5e954Da5c61B3423D81E2277431Ac043f3), explicit request version selection and compatible decoding SDK. It is a different router/ABI from v3 SwapRouter02. Do not send Trading API command calldata into the V1 single-function executor. Supporting it requires a new validated adapter and fresh plan commitments.

## Preflight to implement

- Chain ID matches configuration; RPC returns fresh consistent block number/hash.
- Every factory/router/quoter/account/registry/executor address has code; record runtime hashes and verified source references. Resolve factory pool and check tokens/fee.
- Installed SDK/contracts map to chosen deployed release and linked libraries; record artifact/release digest and official catalog commit.
- Account clone owner, recovery, initialized status, roles, allowed selectors and timelock match intended configuration.
- Standard tokens' addresses, decimals, balances and allowance are verified; enough test ETH for actual account creation/operations.
- ENSv2 names registered, normalized and resolving with current library; endpoint fetch safety enforced.
- Intent/quote/consent deadlines fit upstream account delays. Do not quote first and assume a queued request will finish in time.

## Deployment order

1. Record versions and pinned upstream source/catalog commit. Complete account creation/configuration and any required waiting periods.
2. Deploy PolicyRegistry and non-upgradeable ConsentExecutor with pinned official v3 factory/router. Publish verified source and constructor args.
3. Set the immutable executor consumer permission for nonce state if registry requires it. V1 nonce storage is in executor; no registry consume interface is necessary.
4. Governedly enroll three distinct policy signers and domain contents; record policy IDs/epochs.
5. Configure agent account permissions for exact executor register/cancel/settle selectors as appropriate to the threat model. The register/cancel authority may remain owner-only; settle agent permission must not imply approve/transfer/configuration permission.
6. Grant small bounded account->executor input allowance through governed setup; fund only disposable test tokens. Inspect owner/recovery again.
7. Register immutable intent. Resolve provider/quote, sign exact deltas, preflight, then submit governed settlement.
8. Record event/log/balance evidence; execute account-layer denied action with no funds at risk; complete all adversarial checks.
9. Revoke remaining setup allowance and remove test permissions during teardown if no further demo uses them. Document changes; never reuse old signatures after reset.

## Environments and hosting

Local fixture: mock accounts/router, deterministic sample quotes, conspicuous labels. Local fork: real upstream code at pinned block, test wallets, fork-only effects. Live Sepolia: registered ENS names, official deployment lineage and public transactions. Mainnet: explicitly out of scope.

Host Next.js in a Node runtime with HTTPS and persistent SQLite storage. If using an ephemeral/serverless host, move persistence to a supported persistent database service rather than pretending local SQLite survives redeployment. Use server-only RPC credentials, rate limits, origin checks and HTTPS. A public read-only demo must not expose test private keys. Builder wallets can sign during live judging; third parties should be able to explore read-only evidence without signing.

## Hosted startup and recovery

Use a single Node host with a TLS reverse proxy in front of the loopback Next.js listener, a private persistent disk, and a supervised reconciliation worker. Install from the pinned lockfile, including build and worker tooling. Compile the contract artifacts before building the application. The app and worker must share the same database and environment.

Set the exact HTTPS `CAELIVREN_ORIGIN`, absolute persistent `CAELIVREN_DB`, `CAELIVREN_LOCAL_ENDPOINTS=0`, `CAELIVREN_EVIDENCE_MODE=live`, and a server-side `SEPOLIA_RPC_URL`. Leave `CAELIVREN_CONFIRMATIONS` empty to use finalized indexing. Initialize a fresh database through the existing database module or restore a verified snapshot. Run `npm run release:preflight` before exposing the server; it checks configuration, SQLite integrity, fresh Sepolia blocks and deployed bytecode. Start the worker with `npm run reconcile` and web process with `npm run start`. Configure the process supervisor to restart failed processes and monitor health and reconciliation lag.

### Backup and restore

- Back up a current database using `npm run db:backup -- <source.sqlite> <new-backup.sqlite>`. Use a new filename on a private persistent volume. The online SQLite snapshot includes committed WAL state and is integrity-checked. Restrict backup directories and off-host storage to the application operator.
- Restore separately with `npm run db:restore -- <backup.sqlite> <new-database.sqlite>`. It refuses an existing destination, verifies schema and integrity, and invalidates restored sessions and sign-in challenges.
- Stop the web process and worker before switching their database path. Retain the previous database and its WAL files. Point both services at the restored file, run release preflight and reconcile until the index is ready, then verify intent status and operation/audit history before accepting new requests. Reopen wallet sessions through normal sign-in.
- Schedule encrypted off-host snapshots using the hosting provider's backup facility and rehearse restoration after changes to storage/schema. Never copy a running SQLite main file alone or restore directly over the active file.

The R3 rehearsal used a private copy of the existing database and a placeholder HTTPS origin. Actual host TLS, disk durability, backup scheduling and service supervision require verification on the chosen host.

## Rollback

Pause new discovery/submission, retain submitted tx hashes and reconcile chain before retrying. Redeploying an executor changes domain and invalidates old signatures for the new deployment; old deployed executor still exists, so cancel old active intents/revoke account permission and allowance. Never label a frontend redeploy as on-chain rollback. On irreversible successful settlement, record completion; do not automatically compensate or pay again.

Complete templates/VERSIONS-AND-DEPLOYMENTS.md with actual addresses, receipts, config and root roles. At handoff every deployment record remains pending.
