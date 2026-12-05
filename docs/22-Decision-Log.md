# Decision log and handoff status

| ID | Decision | Status / reason |
| --- | --- | --- |
| ADR-01 | ConsentFrontier V1 is hackathon project; RecallGraph V5 is deferred personal project | Preserved from user direction |
| ADR-02 | Consent binds one exact plan digest | Mandatory correction to prior generic-toggle simulator |
| ADR-03 | Immutable intent bounds plus versioned policy exceptions | Prevent temporary consent from becoming permanent authority |
| ADR-04 | Non-upgradeable custom executor, separate registry | Stable verifying domain and explicit administrative boundary |
| ADR-05 | One Sepolia chain, one governed account, three distinct EOA authorities | Narrow MVP; cross-stack runtime proof pending |
| ADR-06 | Direct Uniswap v3 single-pool exact-input route | Genuine settlement with reconstructable calldata; API/Universal Router stretch |
| ADR-07 | Pool/fee universe is hard; one otherwise-disallowed fee can receive exact consent | Economic alternatives without arbitrary router target exceptions |
| ADR-08 | Bounded enumeration with fixed-plan minimality plus Pareto labels | Exact within stated space; no new algorithm/global optimum claim |
| ADR-09 | Gas units remain separate estimate in Pareto vector | Avoid unsourced currency conversion or false certainty |
| ADR-10 | Policy epoch changes invalidate all matching plan roots | Conservative fail-closed snapshot semantics |
| ADR-11 | Nonces/burns live in ConsentExecutor | One source for consume/revoke atomicity; registry identifies signer |
| ADR-12 | Bounded preconfigured account->executor allowance | Avoid assuming atomic account batching; root setup exposure disclosed |
| ADR-13 | ENS discovery is informative; on-chain enrollment is authoritative | Prevent name/endpoint change from granting funds authority |
| ADR-14 | Optional LLM; deterministic engine is correctness path | Lightweight M4 operation and untrusted model output |
| ADR-15 | Documentation first, implementation starts with integration feasibility | No implemented/tested contract claims at handoff |

## Known implementation decisions still requiring actual evidence

Exact latest npm versions and supported compiler; Bloxchain supported operation functions and delays; official deployment code hashes; actual test tokens/pools/liquidity; registered names/endpoints; hosting with persistent SQLite; final team/track eligibility. These are explicitly gated external facts, not permission to invent methods or omit verification.

## What exists at documentation handoff

Repository Markdown specifications, normative machine-readable interface/schema artifacts, synthetic solver fixtures, evidence templates, consolidated Markdown/DOCX/PDF and an archive. The builder script/documentation checks create no financial application. Application/contract folders in the architecture are planned only.

The next implementation action is M0. The first protocol coding action is shared hashing and parity vectors. No further ideation round is required.
