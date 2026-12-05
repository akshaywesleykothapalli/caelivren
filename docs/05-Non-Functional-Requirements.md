# Non-functional requirements

These are proposed targets. No performance, availability or security measurement has been run for the application.

| ID | Quality | Target / acceptance criterion | Measurement |
| --- | --- | --- | --- |
| NFR-01 | Authorization integrity | Zero successful unauthorized settlements across required unit/fuzz/adversarial suite | T-06 to T-16 |
| NFR-02 | Determinism | Same snapshot/candidate manifest produces identical normalized solver output in 100 repeats | T-04 |
| NFR-03 | Bounded computation | <=12 candidates, <=8 atoms, <=3,072 subset evaluations in V1; reject out-of-bound requests | Solver counters |
| NFR-04 | Solver latency | p95 <=250 ms excluding RPC/LLM on M4 16GB over 100 max-bound fixtures after warmup | Capture runtime, fixture hash, timing distribution |
| NFR-05 | Discovery latency | Quote/discovery deadline 10 seconds; p95 target <=8 seconds on demo RPC; return named failures on timeout | 30 live requests; report actual RPC/provider |
| NFR-06 | UI responsiveness | Local navigation p95 <=300 ms; show pending state within 250 ms after click | 20 browser interactions |
| NFR-07 | Settlement gas | Target custom verifier overhead <=500,000 gas excluding swap/account governance; record full total separately | Foundry gas report and live receipt; revise target only with explanation |
| NFR-08 | Durability | Restart loses no acknowledged stored signature; chain state rebuilt from deployment block with block-hash validation | Crash/restart test |
| NFR-09 | Idempotency | Repeated identical HTTP operations create one stored operation; chain lock prevents duplicate economic effect | T-12, T-15 |
| NFR-10 | Secrets | No production/private signing keys in web bundle, repo, logs, prompts or exported evidence | Manual review and secret scan |
| NFR-11 | Accessibility | Entire approval journey keyboard-usable at 200% zoom and 375px width; visible focus, labeled inputs, text status alongside color | Browser review |
| NFR-12 | Observability | Each failure includes stable code and correlation ID; no stack trace/secrets returned to users | Contract/API error mapping review |
| NFR-13 | Test reproducibility | Compiler, dependencies, git SHA, chain/block and fixture digest recorded with results | Evidence ledger |
| NFR-14 | Demo reliability | Three complete rehearsals including cold restart; no signature reused across reset intents | G-DEMO |
| NFR-15 | Resource budget | One web process, SQLite, browser, optional one local model; no sustained red memory pressure during 15-minute rehearsal | Activity Monitor and measured process memory |
| NFR-16 | Availability | Hackathon target: app accessible throughout judging window; cold-start tested; public read view needs no builder credentials | External URL check before submission |
| NFR-17 | Input safety | Max 64KiB provider response, 5-second fetch timeout, no private-address fetch/redirect, rate limits per document 08 | T-19 |

Public-chain confirmation latency is outside the app's control. Display estimates without promising settlement time. A six-block confirmation setting is a demo convention, not Ethereum economic finality. Expose actual finalized status if the RPC supports it.
