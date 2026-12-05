# P2 — ENSv2 preflight and registration plan (read-only so far)

Checked 2026-12-05, Sepolia block 12275561 (evidence/ensv2-preflight.json, scripts/check-ensv2.ts). No transactions sent.

## Verified
- Official docs (docs.ens.domains/learn/deployments, /web/ensv2-readiness, /ensv2/eth-registrar, /ensv2/permissioned-resolver): ENSv2 is the active deployment on Sepolia; v1 Sepolia contracts are "no longer in use".
- ENSv2 contracts have code at the documented addresses: RootRegistry 0xB458…C43f, ETHRegistry 0xD4eB…8B4, ETHRegistrar 0xf633…a3d3, UniversalResolverV2 0x24E1…2D72, PublicResolverV2 0xdC4a…386F.
- viem 2.58.10 (floor 2.35.0) resolves through 0xeEeE…EeEe, an ERC-1967 proxy whose implementation is 0x6d80F2172CFdEc5730fE683860C33d26fC42e6F1 (documented ManagedUniversalResolverProxy).
- Readiness test ur.integration-tests.eth → 0x2222…2222 (PASS: library uses the new Universal Resolver). test.offchaindemo.eth fails on Sepolia (CCIP demo not available there; not a Caelivren dependency).
- Registrar price for a 5+ character label, 1 year: 8.000021 USDC base, 0 premium.
- Payment tokens accepted by the registrar (getRegisterPrice succeeds): Circle USDC 0x1c7D…7238, MockUSDC 0x240b…14aa, MockDAI 0xF6fa…572b. Not accepted: the readiness page's "test USDC" 0x16f9…aA8e and "test DAI" 0x2780…9664 (revert) — docs discrepancy recorded.
- MockUSDC and MockDAI expose permissionless mint(address,uint256); simulated from the owner, ~142k gas. Owner and broadcaster hold 0 of every token.
- caelivren-supplier.eth and caelivren-treasury.eth are available and do not resolve.
- [redacted prior ENS identity] resolves on Sepolia to the protected real-funds wallet [redacted protected wallet]; it must not be used.

## Proposed writes (each needs user approval in MetaMask, Sepolia only, test tokens only)
1. Owner mints 20 MockUSDC to itself (free test token, no real value).
2. Per name: approve exactly the quoted price to ETHRegistrar (not unlimited), commit, wait ≥60 s, register for 1 year.
3. Resolver and records via the official ENS Sepolia app (sepolia.app.ens.domains), which deploys/uses the account's PermissionedResolver.
4. Records: addr(60) and text `com.caelivren.endpoint`; verify by chain reads at a recorded block.
5. Fail-closed tests: missing name, missing/malformed endpoint, changed endpoint after a recorded block.
