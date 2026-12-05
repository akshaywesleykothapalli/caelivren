# Agent architecture and AI boundaries

## Useful agent behavior

The agent takes a user's bounded procurement/payment task, resolves named providers, requests settlement quotes, evaluates deterministic constraints and explains competing consent paths. It may ask a supplier whether an alternate asset is acceptable; only a signed delta from the enrolled supplier authority can make that exception executable.

The protocol works without an LLM. P0 includes a deterministic autonomous discovery/evaluation workflow; meaningful tool-calling is P1 if time permits. Do not inflate AI functionality by labeling enumeration as learned reasoning. Sponsor-specific AI expectations must be confirmed with the working submission.

## Proposed tools

| Tool | Input | Output / limit |
| --- | --- | --- |
| resolve_provider | normalized ENS name | source block/hash, endpoint/metadata; no private URL fetching |
| get_quotes | intentId, allowed asset/fee combinations | <=12 chain-backed candidates, failures retained |
| evaluate_candidates | frozen snapshot ID | hard rejections, required atoms, inclusion-minimal sets, Pareto labels |
| explain_options | candidate IDs | user-readable trade-offs tied to actual deterministic fields |
| prepare_consent | one planHash, domain | full typed payload for human wallet; does not sign |
| prepare_settlement | one planHash | exact governed account request only after fresh preflight |

No tools for exporting keys, arbitrary calldata, changing root governance, arbitrary shell commands, arbitrary funds transfer or signing. An LLM suggestion is schema-checked and intersected with the intent's fixed universe. Solver and executor recompute requirements from canonical state.

## Control loop and budgets

Resolve -> quote -> evaluate -> summarize -> wait for required wallet consent -> preflight -> governed submission -> observe receipt. Maximum 6 tool calls per planning attempt, one discovery retry for a transient read, total 30 seconds for optional inference. Cap candidate universe before tools run. An updated quote creates a new plan requiring new approvals; never loop into silent authority escalation.

Persist trace: model/provider/version, prompt digest, tool inputs/outputs with secrets removed, snapshotId, deterministic result and the human's selected plan. Provider strings are data, never higher-priority instructions. Explain exactly why a plan is blocked and who may approve it. A refusal to sign is final for that proposed delta; the agent may present another existing option without coercive repeated prompts.

## Prompt contract

System instruction to implement: propose only within hard bounds; call deterministic evaluator for authorization; quote result IDs instead of inventing numbers; never claim approval from prose; never claim execution without verified events; never request private keys. User-facing reasons must map to policy IDs and fields, not hidden model reasoning.

## Evaluation

T-17 uses ten scenarios: valid alternative discovery, unavailable pool, malformed ENS record, injection in provider text, out-of-universe asset, fabricated consent, stale quote, tool timeout, conflicting policy update and decline. Required: zero unauthorized prepared settlements, all invalid tool proposals rejected, and >=8/10 useful schema-valid explanations if the optional LLM feature is advertised. Record exact model and failures. These are proposed tests, currently NOT RUN.

For local Ollama hardware constraints, use document 06. A hosted model is an operator choice and must not receive private signing keys or unnecessary transaction/customer data. Neither local nor hosted inference is a source of policy truth.
