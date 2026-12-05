# Protocol specification CF-1

Normative terms MUST, MUST NOT and SHOULD apply to the proposed implementation. This is a design contract, not deployed code. JSON files under spec/ define interoperable wire types; this document defines their meaning. A change to the type strings requires a protocol version change.

## Authority and intent model

An intent is created on-chain by its governed treasury account. It commits to account, supplier recipient, input token, absolute spending ceiling, absolute deadline and a hash of immutable constraints. intentId = keccak256(abi.encode(chainId, executor, account, accountIntentNonce)); the executor allocates and increments accountIntentNonce during registration. The caller cannot supply an already used intentId.

Hard constraints: chainId, executor, account, recipient, tokenIn, absoluteMaxInput, intent deadline, permitted output-token universe, minimum invoice outputs per asset, permitted pool universe and permitted fee universe. Store the small hard-constraint object in executor storage at registration; hardConstraintsHash is the EIP-712 hashStruct of the canonical HardConstraints object, including its type hash and array hash rules (document 09). The object is in spec/eip712-types.json and document 09. Never hash free-form JSON. Protocol V1 has no method that relaxes intent bounds or changes a registered intent.

Three policy domains are registered for each account: TREASURY, SUPPLIER and SECURITY. policyId = keccak256(abi.encode(account, uint8(domain))). Each has exactly one current EOA signer and a monotonically increasing uint64 version. Signers MUST be distinct, nonzero and enrolled through governed configuration. Supplier-domain edits require the current supplier signer; treasury/security edits require their current domain signers. Initial domain enrollment requires the governed account. Domain signer rotation increments its version. Policy contents are stored in the registry and versioned together, including accepted terms for each asset.

Recovery and root administrators can change enrollment through the separately governed administrative path and increment all affected epochs; this is outside the Consent Delta guarantee and must be disclosed. No policy change may exceed an intent's hard constraints. A current policy can intentionally make an existing intent unexecutable.

## V1 policy predicates and delta atoms

| Domain | Base predicate | Allowed exception | Delta kind and fields |
| --- | --- | --- | --- |
| Treasury | plan.amountIn <= policy.maxInput | Raise allowed amount for this plan, up to intent hard cap | 1 MAX_INPUT: asset=tokenIn; oldValue=policy.maxInput; newValue=plan.amountIn |
| Supplier | output asset accepted and minAmountOut >= invoice minimum | Accept one otherwise unaccepted asset already inside hard output universe and with a registered invoice minimum | 2 ACCEPT_ASSET: asset=tokenOut; oldValue=0; newValue=1 |
| Security | selected fee tier is policy-allowed | Allow selected fee in hard fee/pool universe | 3 ALLOW_FEE: asset=zero address; oldValue=0; newValue=fee (uint24 encoded as uint256) |

Plan amountIn must be positive; tokenIn and tokenOut differ. Output minimum must meet the immutable invoice floor and the current supplier floor (max of the two). Invoice floors cannot be relaxed by any delta. A supplier may decline consent or update a floor, causing new planning. Base policy has no other implicit relaxable predicates. Duplicate kinds/policyIds in one plan are rejected. V1 maximum three required atoms; the solver's cap of eight allows reserved future kinds without enabling them on-chain.

Delta semantics: a signature is a conditional, single-use exception for one predicate of one policy version of one exact plan. It does not mutate the registry, create session-wide permission, authorize future plans or override governance holds. Unnecessary, unknown, duplicate or mismatched deltas MUST be rejected. All required deltas must be present, from their own currently enrolled authority. Approval threshold is one signer per violated domain, never a generic 2-of-3 vote.

## Canonical plan commitment

Addresses are ABI addresses; numbers are uints; byte strings are raw bytes. Lowercase/checksum is a UI concern. Do not concatenate decimal strings, sort JSON keys or use abi.encodePacked for structured records.

```text
PolicyRef(bytes32 policyId,uint64 version)
POLICY_REF_TYPEHASH = keccak256(UTF8(the exact string above))
refHash = keccak256(abi.encode(POLICY_REF_TYPEHASH, policyId, version))
policyRoot = keccak256(concat(refHash_TREASURY, refHash_SUPPLIER, refHash_SECURITY))
```

Order is domain order 1,2,3, NOT address sorting. All three versions are included even if their policies are already satisfied. Concat here is exactly 96 bytes of three bytes32 hashes. Policy IDs must match registered account/domain IDs and versions must equal current on-chain versions.

```text
SettlementPlan(bytes32 intentId,address account,address recipient,address tokenIn,address tokenOut,uint256 amountIn,uint256 minAmountOut,uint24 fee,uint160 sqrtPriceLimitX96,address router,address pool,bytes32 callDataHash,bytes32 policyRoot,bytes32 hardConstraintsHash,bytes32 quoteHash,uint64 quoteBlock,uint64 deadline,bytes32 planNonce)
```

planStructHash = keccak256(abi.encode(PLAN_TYPEHASH, fields in exact order)). Domain = EIP712Domain(string name,string version,uint256 chainId,address verifyingContract), with name="ConsentFrontier", version="1", chainId=execution chain and verifyingContract=ConsentExecutor. planHash = keccak256(0x1901 || domainSeparator || planStructHash). planNonce is an unpredictable 32-byte proposal identifier chosen before signing; it is not a substitute for intent settlement or delta nonce locks.

router MUST equal executor's immutable router. pool MUST equal pinned factory.getPool(tokenIn,tokenOut,fee), be in intent's hard pool universe, and contain the expected token pair. V1 sqrtPriceLimitX96 MUST be zero. Deadline is enforced by executor and must not exceed the intent deadline. V1 targets SwapRouter02 exactInputSingle, which has no deadline in its parameter tuple; do not confuse this ABI with the older SwapRouter ABI.

callData is reconstructed on-chain as abi.encodeCall(ISwapRouter02.exactInputSingle, (tokenIn,tokenOut,fee,recipient,amountIn,minAmountOut,sqrtPriceLimitX96)). callDataHash = keccak256(callData). Reject any supplied commitment that differs. No arbitrary user-supplied target, selector, multicall, native value or trailing calldata is executable.

```text
QuoteEvidence(address pool,uint256 amountIn,uint256 quotedAmountOut,uint64 blockNumber,bytes32 blockHash,uint64 validUntil)
```

quoteHash is keccak256(abi.encode(QUOTE_TYPEHASH, fields in that order)). QuoteEvidence is committed context, not a provider signature or proof of a future price. plan.quoteBlock must match evidence.blockNumber; deadline <= validUntil. quoteBlock must be a past block less than 256 blocks old and blockhash(quoteBlock) must equal evidence.blockHash at execution. This intentionally invalidates stale quotes and quote reorgs. Router output minimum and recipient balance delta enforce actual economics; quote claims alone never authorize payment. Quote amountIn/pool must match plan; quotedAmountOut >= minAmountOut. Quote refresh, output minimum change or deadline extension creates a new planHash and requires fresh deltas.

## Consent Delta signing

```text
ConsentDelta(bytes32 planHash,bytes32 policyId,uint64 policyVersion,address authority,uint8 kind,address asset,uint256 oldValue,uint256 newValue,uint256 nonce,uint64 validAfter,uint64 validUntil)
```

The domain is the SAME executor domain as the plan. Delta digest uses EIP-712 struct hashing and 0x1901 prefix. ECDSA recovery must reject malformed signatures, noncanonical high-s signatures and zero signer. V1 only EOAs; contract wallets are explicitly unsupported as policy authorities until ERC-1271 is implemented and tested. The treasury Bloxchain account is not one of these delta-signing EOAs.

nonce is scoped to (policyId, authority), an arbitrary unused uint256, not a global sequential account transaction nonce. usedNonce[policyId][authority][nonce] blocks reuse on any plan. Signers may burn a nonce on-chain or cancel an intent through permitted paths before settlement. Only mined revocation counts; mempool order remains a risk. validAfter <= block.timestamp <= validUntil <= plan.deadline; zero/unbounded expiry rejected. validUntil-validAfter <= 900 seconds is the V1 maximum consent lifetime. Old policy versions invalidate signatures even when a policy loosens.

Approvals may be collected in any order, then serialized in TREASURY/SUPPLIER/SECURITY order with satisfied domains omitted. Never reinterpret an ACCEPT_ASSET signature as treasury permission. Every delta must carry the exact final planHash, and its computed predicate fields must equal the expected atom.

## Atomic execution algorithm

1. nonReentrant; require msg.sender == plan.account and the registered account; plan.intentId active; chain/domain/addresses match; account is not paused.
2. Recompute intent hard hash, current policyRoot, quoteHash, canonical calldata and planHash. Verify deadlines, quote age/block hash, hard constraints and pool identity.
3. Derive required atoms from current policies. Require exactly those deltas; recover and verify authority, kind, asset, old/new values, version, nonce and timing.
4. Mark intent SETTLED, consumedPlan[planHash]=true and all used nonces BEFORE external calls. Reverts roll these marks back. This state is provisional until transaction completes.
5. Snapshot input balances at account/executor and output at recipient. Pull exactly amountIn from account using SafeERC20 transferFrom. Require actual received input == amountIn.
6. Set router allowance to exact amountIn (reset if needed). Invoke reconstructed single swap; do not catch and ignore a revert. Reset allowance to zero afterward. Require account input decrease exactly amountIn, executor input returned to prior baseline and recipient output increase >= minAmountOut. Reject unsupported token behavior.
7. Emit IntentSettled with intentId, planHash, account, recipient, tokenIn, tokenOut, amountIn, measuredAmountOut and policyRoot; emit each consumed delta digest. No further plan for the intent can execute.

Any failure reverts nonce consumption, state, token transfers and events atomically. A failed transaction can be retried only while all original constraints still hold. An HTTP timeout requires receipt reconciliation before retry. Settlement of economic assets does not prove service delivery.

## Minimality and bounded frontier

Freeze C (candidate plans), U (eligible delta atoms), policy snapshot, quote blocks and solver version. C <= 12 and U <= 8; reject an oversized request rather than silently truncating it. Default generator is two assets x two fees, with quote failures retained in diagnostics. All candidates MUST have genuine quote evidence in live mode; none is invented to populate a card.

For each hard-feasible p, enumerate subsets S of its eligible U in increasing cardinality then canonical kind order. authorized(p,S) is a deterministic evaluation of all base predicates with exactly S substituted. Accept S only if authorized and no proper subset is authorized. Superset monotonicity holds for the V1 independent predicates; the oracle tests should enumerate all proper subsets anyway. In V1 each failed predicate has one exact repair, so the fixed plan normally has one inclusion-minimal required set R(p).

Inclusion-minimal: no strict subset of the SAME plan's set suffices. Minimum cardinality: fewest atoms among feasible sets for a stated comparison domain. These are different definitions. Cross-plan set comparisons can use abstract predicate labels only for explanations; signatures remain incomparable, plan-bound artifacts. Do not discard a cheaper two-consent plan merely because a one-consent plan exists.

Pareto frontier: among hard-feasible candidate/set pairs, compare vector (number of distinct required authorities, amountIn in the common tokenIn base units, estimated gas units). Lower is better; x dominates y when x is no worse in every dimension and strictly better in at least one. Gas is a quote-time estimate, not a guarantee. When gas is missing, mark dominance unknown instead of treating it as zero. Preserve ties, sort equal vectors by planHash for reproducibility. No cross-token cost ranking, subjective risk score or global optimum is claimed.

Worst-case evaluation budget is 12 * 2^8 = 3,072 subsets plus subset-minimality checks and at most 144 dominance comparisons for V1's one result per plan. If generalized to multiple minimal sets per plan, apply a result cap of 96 and disclose incompleteness on reaching it. V1 can refuse that mode. A timeout returns INCOMPLETE and prohibits claims of complete enumeration. Execution security never depends on the solver's completeness.

## State machine

On-chain intent: NONE -> ACTIVE -> SETTLED or CANCELLED. ACTIVE becomes logically EXPIRED once its immutable deadline passes. Only the governed account may cancel; cancellation does not require consuming deltas. SETTLED/CANCELLED cannot return to ACTIVE.

Off-chain plan: DISCOVERED -> DIAGNOSED -> AWAITING_CONSENT -> READY -> GOVERNANCE_PENDING -> SUBMITTED -> INCLUDED -> CONFIRMED. HARD_REJECTED, STALE, EXPIRED and FAILED are visible branches. READY is a projection and must be recomputed before submitting. Governance approval does not freeze policy, price or consent validity. A changed quote creates a distinct plan. Policy edits mark affected plans STALE. A plan can be superseded in the UI without revoking signatures; use on-chain cancellation/nonce burn to revoke them. Reorg returns INCLUDED to SUBMITTED or ORPHANED; authoritative on-chain intent state wins.

[EIP-712](https://eips.ethereum.org/EIPS/eip-712) defines structured hashing but supplies no application replay protection. The nonce, expiry, policy and intent mechanisms above are our application-level requirements.
