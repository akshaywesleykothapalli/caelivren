# Builder feedback — work in progress

## Bloxchain

Installed @bloxchain/sdk 2.0.2 and @bloxchain/contracts 2.0.0. The SDK requests viem ^2.49.4; the exact lower-bound release did not resolve from the registry during setup. Installing available viem 2.58.10 satisfied the range without forcing peer dependencies.

The official catalog resolver, factory/account addresses and factory implementation pin worked on Sepolia. Account runtime matched the installed artifact after linking official libraries and stripping compiler CBOR metadata; raw runtime lengths differ because metadata differs. The current SDK exposes the BasicFactory and GuardController operations needed for further integration. Distinguishing direct approval delays from separately permissioned meta approval matters for short-lived plans.

The local Sepolia-fork integration passed official factory creation, owner-signed/broadcaster-submitted immediate recovery update, guard schema and target registration, role configuration, genuine forked Uniswap settlement through ConsentExecutor, and removal of bootstrap approval permissions. State and inner outcomes are checked: outer receipt success alone is insufficient.

In installed SDK 2.0.2, `ROLES.OWNER_ROLE` / `BROADCASTER_ROLE` from dist/types/lib.index.js are 66-byte hex encodings of a hash string rather than bytes32. Passing them to encodeAddFunctionToRole fails a length check. The local test derives canonical keccak256 string hashes via viem; it does not modify the SDK. Record this exact installed-version observation for the feedback form; no claim about later versions. Fresh disposable policy signers are used because widely shared Anvil addresses on the public fork may have code and fail the explicit EOA-only gate.

Not yet tested publicly: user-owned creation, live roles/targets, governed settlement and unauthorized action receipts. Builder Feedback Form: not submitted.

## Uniswap

Direct v3 factory/QuoterV2 reads returned genuine quotes for Sepolia USDC/WETH at fees 500 and 3000. QuoteExactInputSingle parameter order differs from SwapRouter02; minimal ABIs were checked against official interfaces. Existing pools avoided requiring liquidity setup for the initial read check.

No Trading API integration was used. No public swap or governed settlement has been executed. Developer Feedback Form: not submitted.

## ENS

Current viem resolves [redacted prior ENS identity] on Ethereum Sepolia. That resolution was a public reuse check, not project-specific ENS registration, identity attestation or proof of wallet control. Buyer/provider registration and record-driven discovery remain pending.
