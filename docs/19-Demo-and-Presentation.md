# Live demo and presentation plan

Target a 3-minute human-narrated video and a separate 4-minute live walkthrough. Official submission constraints are centralized in document 12. Do not claim a prerecorded success is happening live. Fixtures may explain a concept but the settlement sequence must show actual public-testnet evidence.

## Three-minute narrative

| Time | Screen / action | What to say and prove |
| --- | --- | --- |
| 0:00-0:20 | Blocked bounded intent | Treasury, supplier and security each have legitimate independent rules; base policy authorizes none of the selected examples |
| 0:20-0:50 | ENS discovery + actual quotes | Names resolve into provider discovery; real pools provide alternative asset/fee plans; show bounded candidate count |
| 0:50-1:15 | Frontier comparison | Distinguish per-plan minimal consent from Pareto trade-offs; never say global best |
| 1:15-1:45 | Exact plan review + wallet signatures | Select one plan, display amount/recipient/expiry/epochs and each required domain exception |
| 1:45-2:10 | Mixed-plan attempt | Genuine signatures for different plans fail verification; show revert and unchanged balances |
| 2:10-2:40 | Governed settlement | Submit through real Bloxchain account; show actual router/pool event and supplier balance increase |
| 2:40-3:00 | Replay rejection and limits | Second settlement fails; expose tx links, live URL, candidate bounds and unaudited testnet status |

Mining waits may be edited out transparently. If an adversarial transaction cannot be mined during recording, show the earlier actual transaction with its time, or explicitly label a simulation; do not invent a revert receipt. Include an account-layer denied action in the video or clearly linked evidence, not only a verifier-level failure.

## Demo preparation

Register buyer/provider names, initialize policy/intent and funded account ahead of recording. Clear governance setup holds first. Use disposable wallets with visibly different addresses. Generate quotes shortly before signing, and ensure deadlines survive the real account lifecycle. At least two candidate plans need live quote evidence; do not assume fixture numbers will exist on-chain.

Have a plan requiring two consents for the mixed-plan test; if live candidates only need one each, construct a separate real candidate whose base predicates require two without altering hard bounds or prices. Use a distinct intent for adversarial rehearsal so stale signatures do not contaminate the final happy path. Record the policy setup that makes the conflict genuine.

## Judge interaction

Let the judge inspect alternatives and pick one; required authorities sign their own exact exceptions. If one builder operates all role wallets, disclose it. Show decline, stale quote and already-settled states. Expose technical details on demand: full typed object, raw base units, policy root and contract/tx links.

Expected questions: Why not a multisig? Because different plans require different domain-specific amendments, all bound to exact economics; unanimous signatures alone do not choose a safe plan. Is it original? Individual components are prior art; the specific bounded integration is our contribution hypothesis. Is it AI? Deterministic solver is core, optional tool-calling assists discovery/explanation. Is it secure? Test evidence covers stated properties, custom contracts are unaudited and root governance remains trusted.

## Failure handling and rehearsal

If network fails, show a timestamped real successful receipt and explain live failure; keep a clearly labeled local fixture for explanation only. No cosmetic "success" fallback. Rehearse cold start, quote expiry, mixed-plan failure, true settlement, replay and restart three times; record failures. Confirm live URL from a separate browser and ensure a judge can view records without builder credentials.

## Demo fixture (concept only)

Spec/solver-fixtures.json contains synthetic integer amounts: base treasury budget 100, hard ceiling 110, default accepted asset OUT-A and fee 500; competing plans vary amount, asset and fee. These numbers are designed to test minimal/Pareto semantics, not purported Uniswap prices. Replace with actual quotes in live mode.
