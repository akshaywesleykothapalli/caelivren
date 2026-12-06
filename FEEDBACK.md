# Builder feedback

**Status:** consolidated from recorded builder observations on 5–6 December 2026, ready for the project owner to review before submitting the feedback forms. Sources are linked below and in `evidence/` and `PROGRESS.md`. No form completion is claimed.

## Bloxchain (SDK 2.0.2, contracts 2.0.0, Sepolia)

Worked:
- Official catalog resolution, factory clone of a BasicAccount, and runtime/implementation checks.
- Guard function registration with per-selector target whitelists.
- Role batches (add and remove a function from a role).
- The owner-signs / broadcaster-submits meta-transaction path for real calls (enroll, registerIntent, approve, settle).
- Mined rejections for:
  - altered params under the original signature;
  - a submission without the broadcaster role (`NoPermission`);
  - a replay (`InvalidNonce`).
- Removing a function from both roles made a fresh signed request fail with `NoPermission`. The public demo independently reads the current selector permission bitmaps and whitelist targets, including revoked enrollment and scoped cancellation; five rows passed.
- A scoped cancelIntent guard and role grant allowed cancellation of an existing intent through the same independent owner/broadcaster workflow. The finalized executor event and lifecycle projection both confirm cancellation.

Evidence: [allowed settlement](https://sepolia.etherscan.io/tx/0xa7010ef91535393fbdf137b16a613c2d578e735988b820ae5dc3f4ce7ae79141), [role rejection](https://sepolia.etherscan.io/tx/0xfb2a44fec1f8e8d672bd756d38c82c9dca0ebe7d808700808513dd8b76d90aa9), [cancellation](https://sepolia.etherscan.io/tx/0xcd92112c617c03165ce6182a333eda2ce33538664b21da570fc31cd59cef1a65).

Friction observed:
1. **Role hashes:** in 2.0.2, the `ROLES.OWNER_ROLE` / `BROADCASTER_ROLE` exports are 66-byte hex encodings of a hash string, not bytes32. `encodeAddFunctionToRole` rejects them. Workaround: derive `keccak256("OWNER_ROLE")` with viem.
2. **Gas:** governed batches need a far higher outer gas limit than wallets estimate. MetaMask proposed about 16M gas; the role batch needed 70M. Six role-batch attempts failed inside with too little gas before the limit was set manually.
3. **Inner failures:** outer receipt success does not mean the inner execution succeeded. Integrators must decode the inner status, and a consumed meta-transaction cannot be resubmitted. Clearer SDK guidance or a helper that throws on inner failure would help. `assertInnerSuccess` exists, but it is easy to miss.
4. **MetaMask "Added protection" (EIP-7702 smart-account routing):** with it ticked, broadcaster submissions went through MetaMask's DelegationManager. The edited gas limit was dropped, and the broadcaster EOA was re-delegated. Docs on using a plain EOA broadcaster would help.
5. **Whitelist scope:** `WETH.approve` is restricted by target only. Argument-level constraints (spender, amount cap) would let a governed account grant narrower token permissions.

## Uniswap (v3 on Sepolia: factory, QuoterV2, SwapRouter02)

Worked:
- Genuine quotes for WETH/USDC at fees 500 and 3000 at a pinned block.
- A governed swap through SwapRouter02 from our executor, with Swap event and balance checks. The final output was 7.014287 test USDC for 0.00015 WETH.
- Live read-only candidate previews compare both fee tiers with current on-chain governance policies and refresh at a pinned block, reading liquidity and slot0 tick/unlocked state from both genuine pools.

Evidence: [settlement receipt](https://sepolia.etherscan.io/tx/0xa7010ef91535393fbdf137b16a613c2d578e735988b820ae5dc3f4ce7ae79141), [public demo](https://caelivren-supplier.pages.dev/).

Friction observed:
1. QuoterV2 `quoteExactInputSingle` struct field order differs from SwapRouter02 `exactInputSingle`. We used minimal ABIs, checked against the official interfaces.
2. QuoterV2 is non-view and must be called by simulation (`eth_call`). Pinning the quote to a block needs explicit `blockNumber` handling.
3. The Trading API was not used, so we have no feedback on it.

## ENS (ENSv2 on Sepolia)

Worked:
- The official Sepolia ENS app registered both names and set addr and text records.
- viem's Universal Resolver reads, pinned to a block, resolved them.
- The supplier endpoint names a free public HTTPS manifest, verified after finalized ENS record publication. The demo reads that endpoint dynamically and uses its accepted fee tiers in discovery. The deployed read-only AI planner independently resolves both names and supplier terms, uses live v3 quotes and returns model advice only for deterministic eligible candidates. Two actual inference responses and cap rejection were verified. The test owner also published ENSIP-26 draft agent-context and agent-endpoint[web] records on the treasury name, independently verified at finality. Live MCP tools now use those resolved records, supplier terms and current governance/quotes; the MCP endpoint record is prepared for owner approval; see [technical audit](evidence/SPONSOR-TECHNICAL-AUDIT.md).

Friction observed:
1. Registration in the Sepolia app pays in a MockUSDC test token via permit, relayer and a per-owner HCA account. This is not obvious when a user first sees "pay USDC". We checked afterwards that the permit was for the exact amount only.
2. The app connected to whichever MetaMask account was active, which was at first a real-funds wallet. Clearer account confirmation before signing would help.
3. Deployment addresses for ENSv2 on Sepolia had to be cross-checked between the docs and the app's contract config.
4. The current resolver text update uses `setText(bytes,string,string)` with a DNS-encoded name; a legacy bytes32-node ABI reverted in simulation. The supported call and finalized record were verified. Clear migration examples would help.

Evidence: [finalized endpoint update](https://sepolia.etherscan.io/tx/0x7a74ce9788a07e054b42f66e1027a8a2f549ec4f92447be612350a6bef0044c7).

## Tooling (not sponsor-specific)

The `@foundry-rs/forge` npm wrapper always exits 0, even when tests fail. We now call the platform binary directly (`scripts/forge-desktop.mjs`).
