# Builder feedback

**Status:** draft. The AI agent wrote this from observations recorded during the build (5 December 2026), with each source in `evidence/` or `PROGRESS.md`. The user must review and edit it before submitting either feedback form. **No feedback form has been submitted.**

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
- Removing a function from both roles made a fresh signed request fail with `NoPermission`.

Friction observed:
1. **Role hashes:** in 2.0.2, the `ROLES.OWNER_ROLE` / `BROADCASTER_ROLE` exports are 66-byte hex encodings of a hash string, not bytes32. `encodeAddFunctionToRole` rejects them. Workaround: derive `keccak256("OWNER_ROLE")` with viem.
2. **Gas:** governed batches need a far higher outer gas limit than wallets estimate. MetaMask proposed about 16M gas; the role batch needed 70M. Six role-batch attempts failed inside with too little gas before the limit was set manually.
3. **Inner failures:** outer receipt success does not mean the inner execution succeeded. Integrators must decode the inner status, and a consumed meta-transaction cannot be resubmitted. Clearer SDK guidance or a helper that throws on inner failure would help. `assertInnerSuccess` exists, but it is easy to miss.
4. **MetaMask "Added protection" (EIP-7702 smart-account routing):** with it ticked, broadcaster submissions went through MetaMask's DelegationManager. The edited gas limit was dropped, and the broadcaster EOA was re-delegated. Docs on using a plain EOA broadcaster would help.
5. **Whitelist scope:** `WETH.approve` is restricted by target only. Argument-level constraints (spender, amount cap) would let a governed account grant narrower token permissions.

## Uniswap (v3 on Sepolia: factory, QuoterV2, SwapRouter02)

Worked:
- Genuine quotes for WETH/USDC at fees 500 and 3000 at a pinned block.
- A governed swap through SwapRouter02 from our executor, with Swap event and balance checks.

Friction observed:
1. QuoterV2 `quoteExactInputSingle` struct field order differs from SwapRouter02 `exactInputSingle`. We used minimal ABIs, checked against the official interfaces.
2. QuoterV2 is non-view and must be called by simulation (`eth_call`). Pinning the quote to a block needs explicit `blockNumber` handling.
3. The Trading API was not used, so we have no feedback on it.

## ENS (ENSv2 on Sepolia)

Worked:
- The official Sepolia ENS app registered both names and set addr and text records.
- viem's Universal Resolver reads, pinned to a block, resolved them.

Friction observed:
1. Registration in the Sepolia app pays in a MockUSDC test token via permit, relayer and a per-owner HCA account. This is not obvious when a user first sees "pay USDC". We checked afterwards that the permit was for the exact amount only.
2. The app connected to whichever MetaMask account was active, which was at first a real-funds wallet. Clearer account confirmation before signing would help.
3. Deployment addresses for ENSv2 on Sepolia had to be cross-checked between the docs and the app's contract config.

## Tooling (not sponsor-specific)

The `@foundry-rs/forge` npm wrapper always exits 0, even when tests fail. We now call the platform binary directly (`scripts/forge-desktop.mjs`).
