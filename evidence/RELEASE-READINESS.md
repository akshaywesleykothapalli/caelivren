# Release readiness — 6 December 2026

Scope: local Caelivren V1 release candidate against public Ethereum Sepolia, with a hosted supplier manifest. Full application hosting is deferred. Mainnet is outside the authorized scope.

| Gate | Result | Evidence or remaining action |
| --- | --- | --- |
| Application tests | PASS | 157 tests, 10 files |
| Contract invariants | PASS | 34 tests, 1,000 fuzz cases |
| Hash parity | PASS | 16 assertions across five plans |
| TypeScript and production build | PASS | Final R5 clean-source reports on Node 26 and 22 |
| Dependency advisory audit | PASS | Zero known findings at time of check |
| Live cancellation | PASS | F4-cancel-live.json; finalized server acceptance in PHASE-ACCEPTANCE.json |
| R5 final verification | PASS | Both clean lockfile exports, HTTP fork, live Sepolia, browser checks; R5-RELEASE-VERIFICATION.md |
| Clean release revision | OPEN | Review and commit approved changes before publishing |
| R4 supplier endpoint preparation | PASS | Candidate/published checks and hosted launcher rehearsed; R4-PUBLIC-MANIFEST.md |
| Public supplier manifest | PASS | Free Pages HTTPS deployment and finalized Sepolia ENS publication verified; R4-PUBLIC-MANIFEST.md |
| R3 local recovery and deployment tooling | PASS | Backup, separate restore, integrity check, hosted config preflight and finalized reconciliation tested; see R3-RECOVERY.md |
| Actual hosted infrastructure | OPEN | Verify TLS, durable disk, supervisor, off-host backups and monitoring on chosen host |
| Internal R2 security review | PASS | R2-SECURITY-REVIEW.md; supplier endpoint hardening and regressions |
| Independent security review | OPEN | External reviewer must assess contract/application and deployment assumptions |

## Deployment configuration

Use a supported Node runtime and a persistent SQLite disk. Set CAELIVREN_ORIGIN to the exact hosted HTTPS origin, CAELIVREN_LOCAL_ENDPOINTS=0, CAELIVREN_EVIDENCE_MODE=live, and leave CAELIVREN_CONFIRMATIONS empty for finalized chain indexing. Configure SEPOLIA_RPC_URL server-side. Serve the application with npm run start:hosted following npm run build. Verify /api/v1/health, the supplier manifest, sign-in origin and canonical audit projection. Run npm run reconcile as a supervised worker sharing the same database. Stage a restore from a consistent SQLite backup and verify integrity and recovery before relying on it.

The free Pages supplier manifest and user-approved ENS record are public. No public transaction, deployment, commit or push was performed during R5.
