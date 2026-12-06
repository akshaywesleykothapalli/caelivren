# R2 — Security review (6 December 2026)

Internal source review against docs/10. Scope is testnet V1; no public writes or contract redeployment.

## Findings remediated

- Supplier discovery DNS timeout excluded name resolution. A stalled lookup could outlast the documented five-second request budget. DNS and transport now share a monotonic deadline; a timed-out lookup cannot initiate a connection.
- Supplier discovery address classification accepted deprecated IPv4-compatible IPv6 and non-global IPv6 ranges. It now normalizes IPv4-mapped addresses, rejects scoped addresses and excludes non-global IPv6 and documentation space. Existing pinned DNS, redirect refusal and payload caps remain enforced.

Regression coverage: tests/manifest.test.ts, including stalled DNS and IPv6 address cases. Full application suite: 156 passed across nine files; TypeScript and production build passed. Contract source remains unchanged; R1 established 34 passing contract tests (1,000 fuzz inputs) and 16 hash parity assertions.

## Reviewed controls

- Executor: immutable bounds, pool/router checks, policy root/version, exact-plan deltas, scoped nonces, intent lock, measured balance changes and atomic rollback.
- Policy registry: signer separation, authenticated policy changes and version increments.
- Application: session origin, CSRF, current participant and signer checks, request limits, operation ledger, signed request handling, event-based reconciliation, and manifest SSRF protections.
- Wallets remain user-controlled. Root governance, supported token behavior, upstream libraries and chain consensus remain trust assumptions.

## Remaining release gate

Independent security review is still open. This internal review and automated suite cannot establish independent assurance. Production hosting needs network egress controls, TLS, persistent SQLite backups and tested recovery. No mainnet deployment is authorized.
