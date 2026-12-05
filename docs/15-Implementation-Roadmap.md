# Implementation sequence and critical path

Begin with M0 immediately. The sequence below is a proposed 18-24 focused-hour MVP budget plus integration waiting time; it is not a promise that the event deadline can be met. Work is sequenced for one builder. Assign actual owners and record start/finish times; optional parallel work does not remove dependencies.

| Milestone | Planning budget | Work and deliverable | Exit gate / depends on |
| --- | --- | --- | --- |
| M0 Integration feasibility | 2-4h plus upstream holds | Verify installed releases/catalog, create governed account, inspect roles/recovery, call a harmless target, prove account-layer rejection; resolve ENSv2 name; quote official v3 pool | Real SDK/ABI/account lifecycle works; no guessed methods |
| M1 Canonical protocol types | 1.5-2h | Shared structs/hash functions, concrete hard bounds, positive and mutation vectors | TypeScript/Solidity parity (T-20); M0 |
| M2 Registry and verifier | 4-5h | Policy epochs/signers, intent registration/cancel, ECDSA deltas, nonce burn, intent lock, mock settlement | T-03/05 to T-12/16; M1 |
| M3 Real settlement | 2-3h | Exact input pull, pinned v3 pool/router call, temporary allowance and output checks through account | T-13/14 and public receipt; M0/M2 |
| M4 Solver and API | 2-3h | Frozen candidate generator, deterministic enumeration/Pareto, SQLite and API envelopes | T-02/04/15/19; M1 |
| M5 End-to-end UI | 3-4h | Intent/discovery/frontier/review, three wallets, governance lifecycle and receipts | T-01/18, no cross-plan toggle; M3/M4 |
| M6 Evidence and submission | 2-3h | Adversarial run, three rehearsals, video, feedback, AI/human disclosure and final source pointers | All gates + submission records |
| M7 Stretch | Only after P0 | Optional LLM/local Ollama, richer ENS records, second governed account | Separate evidence; never delay M6 |

## First implementation session: concrete tasks

1. Capture registry versions and compatibility mapping; obtain testnet RPC/faucet access. Do not install guessed versions from prior chats.
2. Deploy/create official governed account and start any mandatory review/timelock now. Inspect owner and recovery before funding.
3. Write a minimal account adapter against the actual tagged ABI. Submit allowed and forbidden operations; store explorer evidence.
4. Resolve one registered ENSv2 name; register required names while setup proceeds.
5. Read official Uniswap factory/router/quoter bytecode; query or seed a standard test pair; obtain a real quote.
6. Decide M0 GO only after operation semantics, delay and token allowance path are known. Record exact SDK functions and permissions in the deployment ledger.

## Stop conditions and fallbacks

If SDK/deployment mismatch, account cannot propagate intended calls, or mandatory delay cannot fit quote/consent lifetime: preserve evidence, ask sponsor for a supported path, and continue independent hash/verifier/solver work. Do not present a bypass account or local mock as sponsor integration. If public RPC/ENS registration is unavailable, build fixture mode but mark the corresponding gate unmet.

If no organic test liquidity exists, initialize a disclosed pool on official infrastructure. If live discovery yields only one candidate, show it and its missing alternatives honestly; product's >=2 gate is still unmet. If optional AI is unreliable, disable it and document deterministic workflow. Never cut plan binding, current-policy checks, hard constraints, intent lock, replay protection or atomic output checks to save time.

## Release freeze

Freeze application features at least four hours before the deadline in document 12, subject to actual start time. Use the remaining window for evidence, human narration, feedback forms and upload. Set an internal submission target at least one hour earlier than the official deadline. These are operational recommendations, not a scheduled automation. No external submissions or messages are authorized by this documentation task.

## Definition of done

The build is done only when the PRD success table and all P0 requirements have evidence. The documentation package is done when its actual files, machine schemas, consolidated exports and quality report exist. These are separate completion states.
