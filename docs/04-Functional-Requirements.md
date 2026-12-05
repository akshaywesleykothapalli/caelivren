# Functional requirements and acceptance criteria

P0 means release-blocking. P1 is stretch and cannot substitute for P0 evidence. All statuses at handoff: NOT RUN. Tests reference document 14; gates reference document 12.

| ID | Priority | Requirement | Measurable acceptance criterion | Verification |
| --- | --- | --- | --- | --- |
| FR-01 | P0 | Discover supplier/agent via ENSv2 | At least two registered names resolve; one endpoint change affects discovery without code edits; missing/malformed records fail closed | T-01, G-ENS |
| FR-02 | P0 | Collect actual alternatives | >=2 live quote-backed plans across assets or fee tiers; quote pool, block, amounts and expiry retained | T-02 |
| FR-03 | P0 | Create immutable bounded intent | Account registration binds all hard fields; every later attempt to exceed/alter a field reverts | T-03 |
| FR-04 | P0 | Diagnose independent policies | Every candidate lists failed predicate, policyId/version, enrolled authority and exact exception; distinct domain signers required | T-03, T-05 |
| FR-05 | P0 | Return inclusion-minimal sets | Full subset oracle agrees for all supplied fixtures; deleting any atom causes failure for its fixed plan | T-04 |
| FR-06 | P0 | Return bounded Pareto frontier | Compare stated 3-dimensional vector; ties retained, dominated fixture marked; unknown gas labeled; candidate manifest exported | T-04 |
| FR-07 | P0 | Present exact-plan signing | Review includes full plan plus own delta, exact numbers and expiry; signing Plan A cannot update Plan B | T-06, T-18 |
| FR-08 | P0 | Verify all required consents | Missing, duplicate, unnecessary, wrong-domain and wrong-signer deltas revert; zero required deltas works only for base-authorized plan | T-07 |
| FR-09 | P0 | Enforce plan binding | Altering each signed plan field or mixing individually valid A/B signatures reverts | T-06 |
| FR-10 | P0 | Enforce live policy and timing | Any policy epoch change, quote reorg/age breach, future delta or expired plan/delta reverts | T-08, T-09 |
| FR-11 | P0 | Single settlement and nonce use | At most one successful settlement per intent across all plans and concurrent submissions; nonce replay rejected | T-10, T-12 |
| FR-12 | P0 | Genuine Uniswap settlement | Official v3 router receipt and pool Swap event; recipient output delta >= minimum; input debited from governed account | T-13, G-UNI |
| FR-13 | P0 | Governed execution | Agent direct transfer/configuration attempt denied on-chain; legitimate account->executor call succeeds; bypass executor call reverts | T-14, G-PC |
| FR-14 | P0 | Cancel or revoke | Authorized cancellation/nonce burn prevents subsequent settlement; unauthorized caller fails | T-11 |
| FR-15 | P0 | Audit lifecycle and recover | Restart/retry does not duplicate intent payment; UI shows hashes, amounts, policy epochs and confirmations | T-15 |
| FR-16 | P0 | Truthful live/fixture modes | Every screen/export labels mode; live outage never silently substitutes fixtures; no success before receipt | T-18 |
| FR-17 | P0 | Atomic failure | Failed swap leaves intent, delta nonces, account balances and allowances unchanged | T-13, T-16 |
| FR-18 | P1 | Tool-calling agent | Trace shows bounded discover->quote->evaluate tool calls; schema-invalid outputs rejected; keys never exposed | T-17 |
| FR-19 | P1 | Local inference option | Small local model produces valid proposals within measured budget or system returns to deterministic workflow | T-17 |
| FR-20 | P0 | Reproducible developer handoff | Fresh checkout follows setup, records versions, builds and runs all P0 checks; actual results attached | G-REPRO |
