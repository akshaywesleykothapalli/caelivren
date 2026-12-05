# Problem evidence, prior art and originality limits

Review date: 5 December 2026. Scope: selected official protocol/product documentation and original ETHGlobal showcase descriptions. Competitor claims below are author-reported; repositories, deployment security and customer usage have not been exhaustively audited. This is not a patent search or proof of uniqueness.

| Primary source | Established or described capability | Consequence for ConsentFrontier |
| --- | --- | --- |
| [AP2 authorization framework](https://ap2-protocol.org/ap2/agent_authorization/) | Verifiable mandate chains and transaction key binding | Do not claim invention of signed mandates or transaction-bound authority |
| [Bloxchain Protocol](https://github.com/PracticalParticle/Bloxchain-Protocol) | Governed operations, roles, reviews and on-chain guardrails | Do not claim invention of account policy governance |
| [OpenDeal](https://ethglobal.com/showcase/opendeal-wg97w) | ENS discovery, agent procurement/negotiation, signed quotes, settlement and human review | Do not pitch generic autonomous procurement as novel |
| [YourTurn 2.0](https://ethglobal.com/showcase/yourturn-2-0-od7iw) | Bounded recovery mandate with separate provider rules and fail-closed execution | Independent policy composition and exact task authority already have close precedent |
| [Try Mandate](https://ethglobal.com/showcase/try-mandate-o28rb) | Separate hardware-backed approver gates permission/ownership changes | Separate approver and approval UI are not new |
| [Gurobi infeasibility analysis](https://docs.gurobi.com/projects/optimizer/en/current/features/infeasibility.html) | Infeasibility diagnosis and feasibility relaxation | Constraint relaxation is established mathematics |
| [EIP-712](https://eips.ethereum.org/EIPS/eip-712) | Typed structured signing | Signature format is a standard; our replay semantics are application logic |

## Research foundations

Inclusion-minimal correction/relaxation sets, authorization negotiation and Pareto optimization are established concepts. V1 uses exhaustive enumeration precisely because its universe is small; it does not introduce a new optimization algorithm. Compare an irreducible conflicting subset (a diagnostic subset of constraints) with a minimal repair set (changes that restore feasibility); the two are not interchangeable. Our engine reports failed independent predicates, not a certified global minimal unsatisfiable core.

The reviewed prior conversation also named LATCH, Perdiem, ContextLock, AgentTrust and Mandate Agents. They remain leads for later audit; this package does not repeat their detailed capability claims without fresh primary-source inspection. The historical absence of an exact equivalent in a bounded search is not evidence that none exists globally.

## Narrow differentiation hypothesis

The proposed contribution is an end-to-end reference protocol that discovers competing economic settlement plans, exposes their exact independent policy exceptions, computes fixed-plan inclusion-minimal consent sets and candidate-relative Pareto choices, obtains EIP-712 single-use plan-bound deltas, and settles one plan through a governed account.

This combination is a design hypothesis until implemented and compared empirically. Signed one-time approvals, independent authorization, ENS discovery, swaps, policy versions and solver enumeration are all prior art individually. A protocol name does not establish a new standard or adoption. Do not use "world first", "globally optimal", "provably unique" or "unprecedented algorithm" in the submission.

## Evidence quality and commercial work

The sources show real engineering mechanisms and analogous product needs. No direct ConsentFrontier customer interviews, pilots, transaction volume, savings, pricing acceptance or retention data exists. The supplier/treasury demo is an illustrative scenario, not demand validation. Interview treasury/procurement platform operators about a recent blocked transaction, authority boundaries, alternative approval workflow, tolerance for exception requests and willingness to integrate. Capture disconfirming evidence as well as enthusiasm.

Measure a prototype against a simple baseline: always reject, always request treasury escalation, and enumerate alternatives without consent minimization. Report completion rate, number of required authorities and amount of scoped authority using identical frozen scenarios. Synthetic scenarios cannot justify a customer productivity claim.
