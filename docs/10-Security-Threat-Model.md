# Security threat model and governance boundary

## Protected assets and assumptions

Protect governed-account input tokens, supplier output, intent uniqueness, authority keys, policy epochs and the integrity of reviewed plan commitments. Assume chain consensus, trusted compiler/library behavior, supported ERC-20 semantics and correct official router/factory identities. RPC/provider claims are not independently trusted authorization. Wallets must display and sign exact typed data.

The executor is a proposed custom, unaudited verifier. Bloxchain governance is an independent enforcement layer. Consent Deltas never waive its time locks, holds, cancellation, target permissions, recovery rules or review thresholds.

## Root governance boundary

The invariant is: through the configured agent execution path, only a plan meeting hard bounds, live policy versions and exact required signatures can settle once. This is not a claim that account owners/recovery administrators cannot transfer assets or reconfigure upstream permissions. They are roots of trust. Changes to policy enrollment, executor permission, implementation, token allowances or upstream account configuration require separate governed actions and are shown in evidence.

Domain signer independence is cryptographic key separation. A builder holding all demo keys is a multi-role demonstration, not independent institutional governance. Display each role and who operates it. Colluding authorities may authorize exceptions within hard bounds; they cannot relax immutable intent bounds through deltas. A compromised root account can create a new intent; this is outside protection for an existing one.

## Threats and controls

| ID | Adversary / attack | Required control | Test / residual |
| --- | --- | --- | --- |
| TH-01 | Agent combines treasury approval for A with supplier approval for B | Every digest contains identical planHash; exact atom derivation | T-06; wallet phishing remains possible |
| TH-02 | Agent changes recipient, amount, route or minimum after signing | EIP-712 all fields + reconstructed calldata | T-06; user must inspect review |
| TH-03 | Replay same signature, different intent/chain/executor | Intent lock, scoped nonce, chain/executor domain | T-10, T-12 |
| TH-04 | Off-chain solver omits a required signer | Executor derives requirements from on-chain policies | T-07; solver can still hide opportunities |
| TH-05 | Old policy signature survives update or signer rotation | All current epochs in root; signer re-read at execution | T-08 |
| TH-06 | Quote stale, reorged or economically false | Quote block identity/age, deadline, router minimum, actual balance checks | T-09, T-13; front-running within bound remains |
| TH-07 | Agent bypasses executor using account transfer permission | Deny generic transfers/configuration; allow only intended executor selector | T-14; root governance remains privileged |
| TH-08 | Malicious token reenters or lies about amounts | Token allowlist, nonReentrant, exact deltas, no exotic assets | T-16; allowlisted token admin risk remains |
| TH-09 | LLM prompt injection via ENS/provider metadata | Treat text as untrusted; schema/tool caps; no signing or arbitrary URL tools | T-17, T-19 |
| TH-10 | Provider redirects endpoint to local/metadata service | Public-IP validation at connection, no redirects, response/time caps | T-19; DNS/network controls must be implemented |
| TH-11 | API/DB compromise changes plan/cache | Wallet recomputes commitment; chain verifies, chain state wins | T-15; denial of service and privacy loss remain |
| TH-12 | Concurrent plans double-settle same intent | Mark intent before external calls; transaction atomicity | T-12 |
| TH-13 | Attacker submits authentic signatures first | Caller restricted to account, fixed recipient/economics | T-14; authorized early execution still possible through permitted account actor |
| TH-14 | Nonce burn/cancel races with settlement | On-chain transaction ordering defines outcome | T-11; cannot promise revocation before mined |
| TH-15 | Upstream account swallows child call revert | Never call it settled without executor event and recipient delta | M0, T-14 |
| TH-16 | Dependency/address drift or guessed ABI | Pin compatible tagged release; verify bytecode and pool/factory | G-PC, G-UNI |
| TH-17 | Emergency pause used as authority expansion | Pause only blocks; unpause increments policy epochs | T-08; root can cause denial of service |

## Invariants to prove with tests

INV-01 settledCount[intentId] <= 1. INV-02 every settled plan meets immutable bounds. INV-03 every consumed delta has current matching policy, signer, exact atom and plan. INV-04 no nonce used twice. INV-05 account input decrease = plan.amountIn and supplier output increase >= plan.minAmountOut on success. INV-06 failed settlement produces no persisted nonce/intent/token changes. INV-07 no agent-configured external target bypasses verification. INV-08 policy root covers all domains. INV-09 solver membership never grants on-chain authority.

## Governance and key procedures

Use separate disposable test wallets for treasury, supplier and security; never reuse deployment keys as all three enrolled signers. Back up test wallet access securely. Owner/recovery enrollment must be inspected on-chain before funding. No signing keys on the API. Record root roles, recovery path, timelock, allowed selectors and allowances. If a signer is compromised, pause its domain and rotate via governed procedure; increment epoch and request fresh plans. The pause/rotation transaction can race with already authorized settlement.

A live demo uses only test assets. Mainnet production use requires independent contract review, dependency review, token risk assessment and operational controls beyond this V1. This is an explicit scope limit, not a claim of audit readiness.
