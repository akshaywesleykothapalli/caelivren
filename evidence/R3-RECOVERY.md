# R3 — Deployment and database resilience

Local operational implementation and read-only Sepolia recovery rehearsal, 6 December 2026.

- Backup and restore commands passed on the actual local database (using separate private copies).
- Both snapshots passed SQLite integrity and foreign-key checks; the original database was retained.
- Restored sign-in sessions were revoked: zero unrevoked sessions remained.
- Hosted configuration preflight passed with a placeholder HTTPS origin, schema CF-1-db-3, actual Sepolia chain ID 11155111 and finalized bytecode checks.
- Reconciliation caught up to finalized block 12279770; ready=true, reorg=false.
- Existing intent #2 projected CANCELLED after restoration. Canonical IntentRegistered and IntentCancelled audit records were retained.
- 157 application tests in 10 files, typecheck and production build passed.
- No wallet writes, commits, push or deployment. A hosted service, its TLS certificate, persistent storage and backup scheduling still need actual environment verification.

See docs/16-Deployment-Guide.md for deployment and recovery steps.
