# Sponsor technical audit — 6 December 2026

Sources: [Official Agentic Markets prizes](https://ethglobal.com/events/agenticmarkets/prizes), [ENSIP-26 draft](https://docs.ens.domains/ensip/26/), [Uniswap V3 docs](https://docs.uniswap.org/contracts/v3/overview), [Bloxchain SDK](https://www.npmjs.com/package/@bloxchain/sdk), [official Bloxchain deployment catalog](https://github.com/PracticalParticle/Bloxchain-Protocol/blob/main/official-deployed-addresses.json). Prize eligibility is conditional, not guaranteed. Owner selected Classic / From Scratch.

## ENS — Best Integration of AI Agents with ENSv2 ($5,000 pool)

**Live interactive demo:** https://caelivren-supplier.pages.dev/

- Two real ENSv2 Sepolia identities: treasury `caelivren-treasury.eth` resolves to governed account `0xd23036Ce512D177D03268aea8d35e1202B98494b`; supplier `caelivren-supplier.eth` resolves to `0x5988851532b4f80751A94E39C7B48814e7bC25B2`. Both names have one owner for the test demonstration.
- Supplier endpoint is read via `com.caelivren.endpoint`; [finalized record update](https://sepolia.etherscan.io/tx/0x7a74ce9788a07e054b42f66e1027a8a2f549ec4f92447be612350a6bef0044c7) and [manifest](https://caelivren-supplier.pages.dev/manifest.json). Identity mismatch or missing record fails closed; manifest fee tiers drive live discovery.
- Genuine hosted inference: Cloudflare Workers AI binding using `@cf/meta/llama-3.3-70b-instruct-fp8-fast`. The agent independently resolves names, validates the supplier manifest, reads the current policy root and exact candidate quotes at a single pinned block. Model receives only public structured candidate facts. It may recommend an existing nondominated candidate matching the requested objective. No signing or write capability. Explanation is advisory, not evidence of consent.
- Browser verified at block **12281454**: amount 0.00015 WETH, fewest authorities, fee 3000, one authority, actual model rationale “Only one choice available, selected based on provided information”; at 0.00018 WETH, highest output, fee 3000, one authority, model rationale “Highest quoted output units among choices”. Same manifest digest `0x73cf0ecd6ac1077547b06b248b44f66d70c905a77aaa3540b2af782d6304ed50`. Input 0.00021 WETH rejected before inference: “Amount outside immutable cap”. These are prospective previews, not executed plans.
- [ENS resolver implementation](../src/ens/resolve.ts#L28-L41), [public AI worker](../src/public-demo/worker.ts), [model gate](../src/public-demo/agent.ts), [adversarial tests](../tests/public-agent.test.ts).
- ENSIP-26 agent context and web endpoint metadata **published and finalized**. The owner submitted the exact two-record resolver multicall, [transaction](https://sepolia.etherscan.io/tx/0xfec63a865c12db72caa7b38ba9de168c13634a583f29803fd5970cc9b268a5ec), canonical receipt block 12281497; finalized read at block 12281506 matched both texts and preserved treasury address and supplier endpoint. [Verification evidence](ENS-AGENT-VERIFY.json). Existing custom manifest record remains unchanged. ENSIP-25 registry association, ENSIP-28 name-owned account claims, ENSIP-31 payment-preference binary records, fleet/subnames and A2A protocol are optional directions and **not implemented or claimed**. The MCP compatibility endpoint is implemented and verified; ENS MCP record prepared, not yet published. See [enhancements](../README.md#integration-stack).

Published treasury custom records (owner's Sepolia test wallet only; zero transaction value):
| Key | Value |
|---|---|
| agent-context | Caelivren is a read-only AI supplier-payment planner on Ethereum Sepolia. Resolves ENS supplier terms, compares Uniswap V3 quotes and evaluates governed consent. No wallet signing or transaction submission. Discover the web interface via agent-endpoint[web]. |
| agent-endpoint[web] | https://caelivren-supplier.pages.dev/ |

## Uniswap Foundation — Build with Uniswap ($3,000 Classic prize pool)

The v3 AMM is an expressly permitted integration route; API, v2, v4, hooks, CCA and Unichain are alternatives, not cumulative requirements. We use real v3 rather than an injected router or dummy quote.

| Sepolia contract | Explorer |
|---|---|
| V3 Factory | [0x0227628f3f023bb0b980b67d528571c95c6dac1c](https://sepolia.etherscan.io/address/0x0227628f3f023bb0b980b67d528571c95c6dac1c) |
| QuoterV2 | [0xed1f6473345f45b75f8179591dd5ba1888cf2fb3](https://sepolia.etherscan.io/address/0xed1f6473345f45b75f8179591dd5ba1888cf2fb3) |
| SwapRouter02 | [0x3bfa4769fb09eefc5a80d6e87c3b9c650f7ae48e](https://sepolia.etherscan.io/address/0x3bfa4769fb09eefc5a80d6e87c3b9c650f7ae48e) |
| WETH/USDC 500 | [0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1](https://sepolia.etherscan.io/address/0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1) |
| WETH/USDC 3000 | [0x6Ce0896eAE6D4BD668fDe41BB784548fb8F59b50](https://sepolia.etherscan.io/address/0x6Ce0896eAE6D4BD668fDe41BB784548fb8F59b50) |

Code: [official deployment constants](../src/swap/deployments.ts#L3-L9), [factory discovery](../src/swap/live.ts#L35-L39), [quote simulation and deterministic candidate construction](../src/swap/live.ts#L49-L63), [router call and measured token deltas](../contracts/src/ConsentExecutor.sol#L198-L219), [pool and quote consistency](../contracts/src/ConsentExecutor.sol#L245-L266). [Settlement receipt](https://sepolia.etherscan.io/tx/0xa7010ef91535393fbdf137b16a613c2d578e735988b820ae5dc3f4ce7ae79141), block 12276420: 0.00015 WETH -> 7.014287 test USDC to ENS-resolved recipient; actual Swap and IntentSettled events and measured balances. Full checked evidence: [governed swap](governed-swap.json).

## ParticleCS — Best Governed Agentic App ($1,750 pool)

Packages: SDK 2.0.2, contracts 2.0.0, current official catalog verified 6 December. Account: [0xd23036Ce512D177D03268aea8d35e1202B98494b](https://sepolia.etherscan.io/address/0xd23036Ce512D177D03268aea8d35e1202B98494b); registry [0x045e4db6b4251a36aabbe08d3e9172d54121aaf8](https://sepolia.etherscan.io/address/0x045e4db6b4251a36aabbe08d3e9172d54121aaf8); executor [0x40c7d1cce7f76d5b168c90fe1b519edaf78c7af6](https://sepolia.etherscan.io/address/0x40c7d1cce7f76d5b168c90fe1b519edaf78c7af6). Owner signs, separate broadcaster executes; user controls distinct test accounts. Treasury, supplier and security sign exact plan-bound exceptions. AI is not a signer. Contracts enforce immutable cap, pool/recipient, current policy epochs, signature/nonce and amount-out constraints.

| On-chain proof | Transaction |
|---|---|
| Scoped guard registration | [guard](https://sepolia.etherscan.io/tx/0xf55c19fe6411f80a55ccfdf2adca42e3ac927fed09a6d6dd659fdc10cd66c4d2) |
| Scoped roles | [role](https://sepolia.etherscan.io/tx/0xb18dc0b01e39718c22111ccb8e3d715ba595266c881294eecd3faee3a80b9a57) |
| Allowed enrolled action | [enroll](https://sepolia.etherscan.io/tx/0x6d11125a048a4d13d43d32e76481ab769c5f70bea0b16353c7c787abb5ac2a5b) |
| Rejected wrong broadcaster | [revert](https://sepolia.etherscan.io/tx/0xfb2a44fec1f8e8d672bd756d38c82c9dca0ebe7d808700808513dd8b76d90aa9) |
| Allowed settlement | [settlement](https://sepolia.etherscan.io/tx/0xa7010ef91535393fbdf137b16a613c2d578e735988b820ae5dc3f4ce7ae79141) |
| Role revocation | [revoke](https://sepolia.etherscan.io/tx/0x426caa39169728585a050c274bdaa218fb54f25f0e587f6bb7addb793afa254a) |
| Scoped cancellation permission and execution | [7a](https://sepolia.etherscan.io/tx/0xf133439532da17ba7cd7963edc81597faa53c024dfc79a817c4ab0bd2edb4f62), [7b](https://sepolia.etherscan.io/tx/0x8bb157b97d77a7a43ad5b6cefd50c1eeead2dca850c4b46be0cb1d06266443ba), [7c](https://sepolia.etherscan.io/tx/0xcd92112c617c03165ce6182a333eda2ce33538664b21da570fc31cd59cef1a65) |

[Guard and roles](../src/setup/governed.ts#L35-L62), [meta signature and submission](../src/setup/governed.ts#L74-L107), [inner confirmation](../src/setup/governed.ts#L132-L147), [exact consent enforcement](../contracts/src/ConsentExecutor.sol#L177-L197), [hard checks](../contracts/src/ConsentExecutor.sol#L222-L275). [Full setup evidence](governed-setup.json), [cancellation evidence](F4-cancel-live.json), [refusal matrix](P4-live-refusals.json). Some negative cases are read-only simulations; do not represent those as mined failures. The public UI independently verified finalized settlement, cancellation and wrong-role rejection. No new transactions required.

## Regression and deployment validation

- 162 application tests / 11 files (5 new agent tests), 34 Solidity tests including 1,000 immutable-cap fuzz cases, 16 cross-language parity assertions, TypeScript and production build all passed; npm audit reported zero vulnerabilities.
- Published manifest independently verified at finalized block 12281396 with correct terms, exact digest and endpoint.
- Five-file direct-upload bundle deployed to Cloudflare Pages; no source repo, wallet state, private SQLite database or credentials transmitted. The AI binding uses free-plan inference; quota exhaustion or runtime failure issues no recommendation. Public demo has no authentication or production-grade abuse controls and does not promise uninterrupted inference.

## Remaining nontechnical gates

Public MIT GitHub repository and human-narrated demo video deliberately excluded by owner. Both Bloxchain and Uniswap require public repo, root FEEDBACK.md and sponsor form; Bloxchain additionally requires 2–4 minute video and note of feedback submission. Feedback draft exists, no forms submitted. Do not present conditional eligibility as guaranteed. ENS public demo, AI inference, and the optional ENSIP-26 metadata transaction are verified. Hedera and Tachi are not integrated or targeted.
