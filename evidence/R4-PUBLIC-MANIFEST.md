# R4 — Public HTTPS supplier discovery

Current finalized Sepolia evidence for block 12279801, hash 0x06b51dd4d18292f186419020aa0ecf761e6d25bc850b5107492aed25febc0097:

- Name: caelivren-supplier.eth
- Resolved supplier: 0x5988851532b4f80751A94E39C7B48814e7bC25B2
- Resolver: 0x8163665CF1226F43846001b3a7C35988750901Ce
- Key: com.caelivren.endpoint
- Current value: http://127.0.0.1:3010/api/supplier/manifest
- Production validation: ENDPOINT_BLOCKED; local endpoint is rejected.

## Hosted preparation

A single managed Node service with a persistent SQLite mount is recommended. Render paid web services offer an HTTPS subdomain and persistent disk; the worker and web process must share one service instance because attached disks are service-specific. Provider selection can be changed without changing the manifest protocol.

Build: npm ci --include=dev && npm run contracts:compile && npm run build
Start: npm run start:hosted
Health: /api/v1/health
Manifest: /api/supplier/manifest
Set CAELIVREN_ORIGIN to the assigned HTTPS origin, CAELIVREN_DB to the securely restored database on the persistent mount, CAELIVREN_LOCAL_ENDPOINTS=0, CAELIVREN_EVIDENCE_MODE=live, SEPOLIA_RPC_URL, and leave CAELIVREN_CONFIRMATIONS empty. The launcher checks release preflight before starting HTTP and the read-only indexer together. Transfer the database separately over a private operator-controlled channel; it must never be in the source repository.

Local production-mode rehearsal on loopback port 3011 with an isolated restored SQLite copy: preflight PASS; worker ready at finalized block 12279801; manifest and health HTTP responses PASS; graceful shutdown. 157 tests, TypeScript and build passed. The candidate verifier rejected the existing localhost URL as expected. No public hosted endpoint was deployed.

## ENS cutover

1. Deploy the reviewed release revision and provision private persistent storage. Verify the actual public HTTPS origin and manifest response.
2. Run npm run verify:manifest -- candidate <public-https-origin>/api/supplier/manifest. Require PASS before editing ENS; the check fetches using production rules and validates exact supplier, chain, output asset and fee tiers.
3. User reviews the ENS Sepolia text record update to that exact URL, using the existing authorized test owner wallet. Preserve the supplier address and other records. Do not update to an unverified or ephemeral URL.
4. After finality run npm run verify:manifest -- published <same-url>. Require PASS and record the receipt/hash, finalized resolver read and manifest digest.
5. Perform a hosted read-only discovery verification and health/audit review. Any new intent or settlement requires separate wallet authorization.

Status: preparation PASS; public deployment and ENS record update OPEN. Existing 7a/7b/7c cancellation is complete. No transactions, push, paid service provisioning or public deployment performed.


## Free Cloudflare Pages deployment — 6 December 2026

The static public manifest was directly uploaded to the free Pages project caelivren-supplier; the dashboard confirmed successful deployment. URL: https://caelivren-supplier.pages.dev/manifest.json. Only manifest.json (386 bytes) was uploaded. No database, code or credentials were uploaded. The application/database remain local; full application hosting is deferred.

Candidate verification PASS at finalized Sepolia block 12280194 (0xab060ab7c56a4c1894da0754fdb8741135b1dc582abe43d1c043d5252fc66c11). Identity and terms correct. Manifest digest 0x73cf0ecd6ac1077547b06b248b44f66d70c905a77aaa3540b2af782d6304ed50. On-chain record still localhost.

Read-only simulation of the ENSv2 supported setText(bytes,string,string) call from owner 0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f to resolver 0x8163665CF1226F43846001b3a7C35988750901Ce passed; zero value; estimated 80952 gas at check time. The selector is 0xc7279f88. Earlier legacy bytes32-node simulation reverted; the previously confirmed text-record transaction proves the supported bytes-name form. No transaction has been sent. Await wallet review for the exact key com.caelivren.endpoint and new URL, then finalized published verification.

User-submitted ENS update: 0x7a74ce9788a07e054b42f66e1027a8a2f549ec4f92447be612350a6bef0044c7, canonical block 12280291 (0xaf0b804b2fc738986e4b3d3a4d199e19cefa4ebc5b7acadb546b9f40e3159b07). Direct owner to resolver, zero ETH value, success. Resolver log contains exact key and new URL. At receipt block supplier identity remains 0x5988851532b4f80751A94E39C7B48814e7bC25B2; endpoint resolves to https://caelivren-supplier.pages.dev/manifest.json. Waiting for finalized publication.

Finalized publication PASS at block 12280310 (0x1024c27b8c2fc6e662947a971387ef6e45a1a4a8977fbef40a3a0c47007c8c6a). The finalized ENS endpoint exactly matches the public Pages URL, manifest fetched OK with production SSRF policy, correct supplier identity and terms, digest 0x73cf0ecd6ac1077547b06b248b44f66d70c905a77aaa3540b2af782d6304ed50. A separate read-only candidate-universe check against the recovered immutable bounds found eligible fees [500, 3000], output USDC, no exclusions; existing intent remains CANCELLED. R4 public supplier manifest/ENS acceptance PASS. Full application hosting remains deferred.
