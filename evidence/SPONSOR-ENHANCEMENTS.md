# Sponsor integration depth — 6 December 2026
Verified public demo: https://caelivren-supplier.pages.dev/; do not conflate public read-only preview with the local wallet-enabled application.

## ENS
- Agent web context and endpoint are actually resolved from ENSv2 at the quote block by UI and worker. Missing metadata fails the AI path closed. Existing finalized record: [transaction](https://sepolia.etherscan.io/tx/0xfec63a865c12db72caa7b38ba9de168c13634a583f29803fd5970cc9b268a5ec).
- New public read-only [MCP interface](https://caelivren-supplier.pages.dev/mcp), stateless JSON-RPC Streamable HTTP compatibility revision 2025-11-25, two tools: discover_and_plan and inspect_governance. No account write or signing tool. Origin validation, request limit, method allowlist, strict inputs, same deterministic solver and inference validation. Public free-plan quota applies. No claim of newest protocol revision or full MCP feature suite.
- Actual remote initialize, tools/list, inspect_governance and discover_and_plan returned correct results at pinned block 12281648, with AI recommendation 0.30%, one authority, output 7.002884 test USDC, minimum 6.932855. Over-cap amount 0.00021 WETH returned tool error.
- ENSIP-26 key agent-endpoint[mcp] prepared and simulated in [ENS-MCP-PREPARE.json](ENS-MCP-PREPARE.json); not yet on chain. Owner must approve it. Existing web endpoint and context preserved.

## Uniswap
In addition to genuine V3 Factory, QuoterV2 and SwapRouter02 settlement, the public UI now reads the actual pool liquidity() and slot0() tick and unlocked state at the same block as the prospective quotes.
Observed at block 12281647:
| Fee | Pool | Active liquidity (raw) | Tick | Quoted test USDC |
|---|---|---:|---:|---:|
| 0.05% | 0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1 | 13261326260023294 | 168803 | 7.001748 |
| 0.30% | 0x6Ce0896eAE6D4BD668fDe41BB784548fb8F59b50 | 8807870061770830 | 168776 | 7.002884 |
Both unlocked; 0.05% has two policy exceptions; 0.30% has one. Raw active liquidity is not TVL or USD. The UI does not infer price impact from tick alone. Historical actual settlement remains 7.014287 test USDC, separate from prospective plan.

## ParticleCS
Live permission matrix from real governed account, not a static document. Minimal ABI calls mirror SDK GuardController getActiveRolePermissions/getFunctionWhitelistTargets/hasRole. At block 12281647, UI displayed five PASS rows, and remote MCP inspect_governance independently returned all PASS at block 12281648.
| Action | Selector | Owner bitmap | Broadcaster bitmap | Expected target |
|---|---|---:|---:|---|
| enroll | 0xc15596b7 | none | none | PolicyRegistry |
| registerIntent | 0xd34058f8 | 8 | 64 | ConsentExecutor |
| approve WETH | 0x095ea7b3 | 8 | 64 | WETH |
| settle | 0xab91cc5a | 8 | 64 | ConsentExecutor |
| cancelIntent | 0xd55f960d | 8 | 64 | ConsentExecutor |
Role memberships and exact single-target lists also passed. These reads do not authorize an action; Bloxchain account and executor enforce actual settlement. Enrollment revocation verified, and historical settlement, cancellation and wrong-role revert are still verified in public UI.

## Acceptance checks
167 app tests, 34 Solidity tests (1000 fuzz iterations), 16 parity assertions, build/typecheck and npm audit (0 vulnerabilities) passed. Only public five-file bundle deployed, no private database or source repository upload. No new wallet transactions were performed by assistant. Public repo, video and sponsor feedback submission remain outstanding, as listed in [technical audit](SPONSOR-TECHNICAL-AUDIT.md).
