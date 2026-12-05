# Implementation instructions for Caelivren

The documents in docs/ describe the authorized V1 scope. Read 03, 09 and 10 before contract work. Do not silently change signed type strings; change protocol version and regenerate cross-language vectors if the encoding changes. Never implement generic approval booleans as authority. Preserve every plan-bound check, policy epoch and intent settlement lock. Separate original hard constraints from exception-eligible policy predicates.

Use deterministic bounded enumeration for correctness. An LLM may propose discovery queries and explanations; it cannot waive constraints, supply authoritative policy or sign for a person. Keep real wallet keys outside code, browser storage and prompts. Do not label mocks, local forks or fixture quotes as public settlement. Do not claim an integration works until its evidence gate has passed. Do not fabricate human review or customer interviews.

Keep implementation commits incremental. Record AI assistance and actual human contributions. Specifications are intended to be edited; keep types, schema, API, docs and vectors consistent. The original documentation handoff preceded implementation. Current test evidence is in evidence/; preserve the distinction between local tests and public integrations. No subagent delegation is required by this file.

The code amendment in docs/23-Implementation-Amendment.md supersedes historical quote-blockhash enforcement and gas-ranking passages. All project files must stay under this Desktop project.

| Invariant | Required test |
| --- | --- |
| Exact-plan consent | test_MixedPlanApprovalsRevert |
| One settlement per intent | test_DifferentPlanCannotSettleSameIntentTwice |
| Immutable economic bounds | testFuzz_AmountsAboveImmutableCapRevert, test_OutputFloorCannotBeWaived |
| Current policy epochs | test_SatisfiedDomainPolicyChangeInvalidatesPlan |
| Single-use nonce | test_BurnedNonceCannotBeUsed |
| Atomic failure | test_FailedSwapRollsBackIntentNonceAndBalances |
| Measured swap output | test_OutputBalanceChecksCatchLyingRouter |
| Independent signing implementation | npm run test:parity |

The public brand and Desktop directory are Caelivren. Preserve the legacy CF-1 EIP-712 domain `ConsentFrontier` in Solidity/TypeScript/specifications until an explicit versioned protocol migration. Do not mass-replace historical test evidence. The user expressly forbids using their real ETH or requesting spending approvals from their existing wallet. Use a separate user-controlled test wallet for any future public testnet setup. No real funds may be used.
