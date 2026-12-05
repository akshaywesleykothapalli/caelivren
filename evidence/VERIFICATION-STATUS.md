# Current verification status (5 December 2026)

Public Ethereum Sepolia evidence now exists for all three sponsor integrations (test assets only):

- Bloxchain: a governed account, scoped guard and roles, an allowed operation, three mined account-layer rejections, and an enroll revocation.
- ENSv2: two registered names with addr and text records, block-pinned fail-closed resolution.
- Uniswap: one governed v3 settlement bound to a Treasury consent for one exact plan.

See evidence/P5-sponsor-matrix.md (requirement → proof), evidence/P4-e2e-report.md (end-to-end trace, negative-test layers, checks) and ../PROGRESS.md.

Anvil and Sepolia-fork rehearsals (`*-rehearsal.json`, bloxchain-fork.json) are local only, not public evidence. Records dated before P1 describe the state at their dates.

Release readiness is conditional:
- no public repository or license;
- no hosted live URL (the endpoint record points to localhost);
- no narrated demo video;
- the feedback forms have not been submitted;
- the official rules were not re-fetchable (Cloudflare 403) and must be rechecked on the Hacker Dashboard.
