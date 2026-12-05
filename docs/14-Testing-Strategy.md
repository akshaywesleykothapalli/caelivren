# Test strategy and adversarial acceptance plan

Status for every application test below: NOT RUN. This package contains requirements, schemas and fixtures, not passing contract or application tests. Documentation checks are reported separately in deliverables/BUILD-REPORT.md.

## Test layers

TypeScript: policy evaluator, full-subset oracle, Pareto comparisons, schema bounds and hashing. Solidity/Foundry: unit tests, fuzzing, stateful invariants and fork behavior. Integration: actual account request lifecycle, ENSv2 records, v3 quotes and settlement. Browser: exact signing UX and failure recovery. Public testnet: one real governed settlement plus real account-layer rejection.

| Test ID | Scenario | Expected result / evidence | Requirements |
| --- | --- | --- | --- |
| T-01 | Registered ENSv2 names and mutable endpoint record | Resolution values and source block recorded; endpoint change affects discovery | FR-01 |
| T-02 | Two asset x two fee live quote reads | Real successful routes retained; unavailable ones explicitly failed; no fabricated price | FR-02 |
| T-03 | Each hard constraint violated separately | Rejected regardless of signatures; exact reason; base policies remain separate | FR-03/04 |
| T-04 | Exhaustive small-universe oracle vs solver | Exact same minimal sets; dominated/tied/missing-gas cases; 100 deterministic repeats | FR-05/06, NFR-02/03 |
| T-05 | Domain ownership and enrollment | Wrong domain signer/update rejected; duplicate signers rejected; monotonic epochs | FR-04 |
| T-06 | Mixed-plan and field tampering | A's treasury + B's supplier never authorize either; each changed plan field invalidates digest | FR-07/09 |
| T-07 | Missing/extra/duplicate/unknown delta | All reject; already-authorized plan with empty deltas succeeds | FR-08 |
| T-08 | Policy edit, rotation, pause/unpause | Old snapshot invalid even if policy loosened; unrelated domain version change also invalidates root | FR-10 |
| T-09 | Plan/consent/quote time boundaries and reorg | <=deadline allowed, >deadline rejected; future validAfter rejected; blockhash/age checks hold | FR-10 |
| T-10 | Nonce replay across plans/executors/chains | Used nonce fails on original executor; foreign domain signature fails everywhere else | FR-11 |
| T-11 | Cancel and nonce burn with ordering | Mined cancellation/burn blocks later settlement; unauthorized revoke rejected | FR-14 |
| T-12 | Two plans submitted concurrently | Exactly one success; second fails IntentInactive; retry cannot double-debit | FR-11 |
| T-13 | Real v3 swap and swap failure | Receipt/Swap event/balances agree; insufficient output/no liquidity reverts all effects | FR-12/17 |
| T-14 | Governance and bypass | Account allows exact operation; agent forbidden transfer/configuration fails on-chain; direct executor EOA call fails | FR-13 |
| T-15 | API crash, timeout, duplicate request, DB rebuild | Same operation recovered; on-chain receipt authoritative; no repeat payment | FR-15 |
| T-16 | Malicious/exotic token, reentrancy, false returns | Reject unsupported behavior; locked state; atomic rollback and zero residual router allowance on success | FR-17 |
| T-17 | Tool loop and injected provider text | Out-of-bound tools rejected; no key access; optional AI explained accurately | FR-18/19 |
| T-18 | Wallet review, stale UI, reload, mobile/a11y | Per-plan consent isolation; all required user states visible and correct | FR-07/16 |
| T-19 | SSRF, oversized inputs, redirects and rate limit | Private endpoints blocked; caps/timeouts/schema enforced | NFR-17 |
| T-20 | Hash encoding cross-language parity | Same intent/hard/policy/quote/plan/delta hashes in viem and Solidity | FR-09, G-REPRO |

## Hash vectors to generate before integrating wallets

Generate exact positive vectors for two different plans and all three delta kinds using disposable test keys only. Include raw type strings, domain, each intermediate struct hash, final digest, signature and recovered signer. Verify independently in TypeScript and Solidity. The type JSON in spec/ is NOT a verified cryptographic test vector. No digest/signature is fabricated in this package.

Negative mutations: all 18 SettlementPlan fields individually; chainId, executor, every PolicyRef/version/order; quote block/hash/validUntil; every ConsentDelta field; array sorting/duplicates; noncanonical ABI trailing data; invalid v/r/s/high-s; wrong primaryType/version/name. Reject mutation even when user-facing display looks the same.

## Fuzz and invariant campaign

Minimum plan: 1,000 fuzz cases per property and 256 stateful runs of depth 32 with recorded seed. Bound fields to avoid meaningless random all-invalid inputs; use valid signatures then mutate state/fields. Handlers create intents, update each policy, collect deltas, burn nonces, cancel, submit competing plans and trigger swap failures. Assert INV-01 through INV-09 after every action. Foundry settings must be committed; if the campaign is reduced due to time, record the actual run and residual gap.

## Integration fixtures and chains

Fast tests use mock router/tokens with explicit fixture labels. Fork tests pin Sepolia block and upstream bytecode. Fork success does not satisfy public-testnet integration gates. Use a standard test ERC-20 pair with recorded decimals and disclosed seeded liquidity if needed. Never claim mock prices are live market evidence. Tests must distinguish official account from a stub account.

## Exit criteria

All P0 rows have command/run ID, commit, exact dependencies, date, chain/block, actual assertion results and reviewer in templates/TEST-EVIDENCE.md. All regressions fixed and rerun in affected tests. G-PC/G-ENS/G-UNI/G-REPRO/G-DEMO pass with evidence. Optional AI can be disabled and reported honestly. A passing suite is evidence of specified properties, not a security audit.
