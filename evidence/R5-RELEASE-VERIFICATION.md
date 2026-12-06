# R5 final release candidate verification — 6 December 2026

Scope: existing main working tree, local deployment with public Sepolia test assets and a free hosted supplier manifest. No new public transaction or contract deployment.

| Check | Result |
| --- | --- |
| Clean lockfile installation, Node 26.7.0 arm64 | PASS — R5-reproducibility-v26-7-0.json |
| Clean lockfile installation, Node 22.14.0 arm64 | PASS — R5-reproducibility-v22-14-0.json |
| Application tests | 157/157, 10 files |
| Contract invariants | 34/34, 1,000 fuzz cases |
| Independent hash parity | 16 assertions, 5 exact plans |
| Typecheck/build | PASS on both runtimes |
| npm advisory check | PASS, zero known findings |
| Authenticated HTTP lifecycle | PASS, R5-http-rehearsal.json; disposable fork, 13 steps, source block 12280406 |
| Browser: fixture, live sponsor gates, cancelled intent | PASS; four verified sponsor gates, cancel and burn CONFIRMED, two stale plans and nine audit entries |
| Live local API | Health OK, CANCELLED projection, audit 9, anonymous mutation 401, cross-origin login 403 |
| Normal local production server | Health OK, live Sepolia, finalized policy, CF-1-db-3 |

The public RPC rate-limited an initial sponsor-gate request (HTTP 429). Direct factory calls confirmed both pools. Public error text was hardened to avoid leaking provider diagnostics; ENS resolution errors now use a safe message. Sponsor gates now verify actual chain ID and finalized state, and settlement requires canonical receipt and exact matching intent/account/recipient event. The retry using a separate public RPC passed all four gates. Final clean exports were rerun after code changes. The earlier fork HTTP run shared the same protocol/API implementation; changes after it affect error disclosure and the sponsor-gate read only.

## Live Sepolia evidence

Finalized block 12280339 (0x2ef1a5a7134edfb1fb0dda6d26a917f29554bcfcd55c99b1797d202a2f9ae5fc):

- Settlement: 0xa7010ef91535393fbdf137b16a613c2d578e735988b820ae5dc3f4ce7ae79141, block 12276420, canonical outer success, inner COMPLETED, exact IntentSettled, status SETTLED, 7.014287 test USDC to supplier.
- Cancellation: 0xcd92112c617c03165ce6182a333eda2ce33538664b21da570fc31cd59cef1a65, block 12277611, canonical outer success, inner COMPLETED, exact IntentCancelled, status CANCELLED.
- Burned consent nonce true; guard registered, executor-only, OWNER sign-only and BROADCASTER execute-only.
- ENS identities correct; production manifest fetched via https://caelivren-supplier.pages.dev/manifest.json. Digest 0x73cf0ecd6ac1077547b06b248b44f66d70c905a77aaa3540b2af782d6304ed50.

## Remaining gates

Release verification PASS for the local testnet candidate. The source snapshot is uncommitted; Git history was preserved. Independent security review, final human review of submission claims, public repository/license, hosted full application and operations remain open. Full application hosting is deferred under the free-hosting decision. The normal local production server was left running at http://localhost:3010 with its original database. No wallet request, new public transaction, commit or push in R5.
