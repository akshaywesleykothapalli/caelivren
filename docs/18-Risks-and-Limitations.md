# Risks, explicit assumptions and non-goals

| Risk | Impact / likelihood judgment | Mitigation and release consequence |
| --- | --- | --- |
| Current Bloxchain SDK/account mismatch | High / unresolved | M0 first; exact tagged compatibility and live permission evidence |
| Mandatory review delay exceeds quote lifetime | High / unresolved | Setup early, inspect supported lifecycle; no hidden timelock bypass |
| Sepolia factory/account creation gas or faucet limits | High / plausible | Verify network overlay and actual simulation; budget test ETH early |
| No useful test liquidity | Medium / plausible | Disclosed seeded standard-token pools; still actual official AMM settlement |
| ENSv2 library/registry drift | Medium / plausible | Supported library, actual names, source blocks and current deployment verification |
| Custom verifier bug | High / plausible | Exact structs, parity vectors, adversarial fuzz/invariants; no production funds |
| Root admin or signer compromise | High / inherent | Separate keys, minimum permissions, pause/rotate; disclose root boundary |
| Malicious endpoint/LLM output | High / plausible | SSRF defenses, schema bounds, deterministic authority checks |
| Candidate universe too narrow | Medium / inherent | Show search manifest and failures; no global optimization claim |
| Event information changes/index lags | High / unresolved | Recheck dashboard/official rules before submission, retain dated evidence |
| Scope overrun | High / plausible | Defer LLM/advanced UI; never remove security invariants |
| Competitive overlap | Medium-high / unresolved | Narrow claims and demonstrable protocol behaviors, not feature stacking |
| No customer validation | Medium-high / known gap | Interview after prototype; label all commercial assumptions |
| AI contribution eligibility | High / team-dependent | Preserve prompts/specs and meaningful human work, no fabricated attribution |

## Explicit assumptions

A-01 all settlement is single-chain Sepolia; no bridge. A-02 authority signers are EOAs and distinct. A-03 account owner/recovery are trusted roots. A-04 input/output tokens follow standard ERC-20 balance/transfer semantics. A-05 allowlisted factory/router are genuine; exact versions are verified at implementation. A-06 supplier accepts a registered invoice floor per asset; these floors express business terms, not an oracle valuation. A-07 all candidate costs use the same input token; gas units are estimates. A-08 <=12 candidates and <=8 atoms, with V1 at most three implemented atom kinds. A-09 endpoint discovery is not authorization enrollment. A-10 a quote is context and availability evidence, not a promise of future execution price. A-11 RPCs and public testnets may fail or reorg. A-12 a successful token payment does not ensure delivery. A-13 no app/contract performance or integration is verified by this documentation package.

## Non-goals and future work

No global minimal permission theorem, universal policy language, credential privacy, formal verification claim, production custody, automatic refunds, legal consent interpretation, delivered-service oracle, session-wide authority expansion, arbitrary Uniswap command interpreter, native ETH path, ERC-1271 authority, cross-chain settlement or token launch. These require separate design and evidence.

Future optional directions: multiple governed treasury accounts, standardized agent/payment records, additional safe swap adapters, richer exception types and contract-wallet signatures. Each expands attack surface and needs a protocol version/compatibility decision. RecallGraph V5 remains outside this hackathon scope and is not a required dependency.

Risk likelihood labels are qualitative engineering judgments, not measured probabilities. Passing V1 gates does not remove root governance, market movement, network or unaudited-code risks.
