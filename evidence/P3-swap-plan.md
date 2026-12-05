# P3 — Governed Uniswap settlement plan

Preflight: evidence/P3-swap-preflight.json (Sepolia block 12276119). Fork rehearsal: evidence/P3-swap-rehearsal.json (PASS, impersonated account, not public evidence).

## Objective
Pay caelivren-supplier.eth (resolved on-chain, fail-closed, to 0x5988…25B2) at least 6 test USDC from WETH held by the governed account 0xd230…494b.

## Bounds registered with the intent (immutable)
- tokenIn WETH 0xfFf9…6B14, absolute max input 0.0002 WETH, output USDC 0x1c7D…7238 with floor 6.000000 USDC.
- Fees {500, 3000}; pools 0x3289…EfF1 (0.05%) and 0x6Ce0…9b50 (0.30%), both verified via the Uniswap factory.
- Recipient = ENS-resolved supplier; deadline = registration time + 3 h.

## Plan (built fresh, deterministic)
- amountIn 0.00015 WETH (> enrolled Treasury maxInput 0.0001) → Treasury consent required.
- Candidates per fee at one pinned block; solver selects the non-dominated plan with the fewest authorities. Rehearsal: 0.30% pool needs Treasury only and quotes more; 0.05% also needs Security → dominated.
- minAmountOut = quote × 99%; must still meet the 6 USDC floor or the plan is ineligible.
- Plan deadline = quote time + 25 min. Consent window ≤ 14 min, single-use nonce, bound to the plan hash.
- On-chain preview must equal the solver's required consent before anything is signed.

## Refusals checked by eth_call before settlement
No consent → MissingDelta; same consent on another plan → InvalidDelta; widened consent → InvalidDelta; exact plan → OK.

## Writes (each approved in MetaMask, Sepolia, test assets only)
1. Owner wraps 0.00015 ETH to WETH. 2. Owner sends 0.00015 WETH to the governed account.
3. Governed registerIntent. 4. Governed WETH.approve(executor, exactly 0.00015 WETH).
5. Treasury signs the ConsentDelta (signature only, no gas).
6. Governed settle. Governed steps: owner signs, broadcaster submits with gas limit 70,000,000 and Added protection unticked.
