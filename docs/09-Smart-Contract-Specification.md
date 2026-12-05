# Smart contract specification

All interfaces below are proposed application interfaces, NOT claims about current Bloxchain SDK methods. No Solidity implementation or security audit is included.

## Deployment units

PolicyRegistry stores current policy versions and signers. ConsentExecutor is non-upgradeable and pins registry, official Uniswap v3 factory and SwapRouter02 addresses. Existing intents remain bound to their executor; migration requires a new intent and signatures. A testnet deployment is unaudited custom code even if a dependency has been audited.

## Canonical hard-constraint hash

```text
OutputFloor(address token,uint256 minAmount)
HardConstraints(address account,address recipient,address tokenIn,uint256 absoluteMaxInput,uint64 deadline,OutputFloor[] outputs,uint24[] fees,address[] pools)OutputFloor(address token,uint256 minAmount)
```

Use EIP-712 hashStruct: OutputFloor entries hashed individually, then concatenated and keccak256'd; fees and pools encoded as one 32-byte ABI word per element, concatenated and hashed. Outputs sorted by numeric token address ascending; fees numeric ascending; pools numeric address ascending. Reject duplicates, empty arrays, zero addresses, tokenIn among outputs, minAmount=0 and more than 2 outputs/2 fees/4 pools in V1. HardConstraints hash is the structHash, not a domain-wrapped digest. Register stores original canonical arrays and hash.

## Proposed application interfaces

```solidity
// Declaration sketch. Full struct fields are normative in spec/eip712-types.json.
interface IConsentExecutor {
    function registerIntent(HardConstraints calldata bounds) external returns (bytes32 intentId);
    function cancelIntent(bytes32 intentId) external;
    function burnNonce(bytes32 policyId, uint256 nonce) external;
    function settle(SettlementPlan calldata plan, PolicyRef[3] calldata refs,
        QuoteEvidence calldata quote, SignedDelta[] calldata deltas) external returns (uint256 amountOut);
    function hashPlan(SettlementPlan calldata plan) external view returns (bytes32);
    function preview(SettlementPlan calldata plan, PolicyRef[3] calldata refs,
        QuoteEvidence calldata quote) external view returns (RequiredAtom[] memory);
}
interface IPolicyRegistry {
    function enroll(address account, DomainPolicy[3] calldata domains) external;
    function updatePolicy(bytes32 policyId, uint64 expectedVersion, bytes calldata canonicalPolicy) external;
    function rotateSigner(bytes32 policyId, uint64 expectedVersion, address nextSigner) external;
}
```

For implementation, define concrete structs once in a shared Solidity library, generate ABI, and align shared TypeScript definitions. `bytes canonicalPolicy` must decode by known domain and reject trailing/noncanonical data; using three explicit domain update functions is preferred if it makes validation simpler. Do not allow arbitrary policy code or arbitrary evaluation callbacks in V1.

## Policy storage

TreasuryPolicy: maxInput uint256. SupplierPolicy: up to two {token, accepted bool, invoiceMinimum uint256}. SecurityPolicy: hard-universe fee tiers with baseAllowed bool. Common fields: account, domain uint8, signer, version uint64, paused bool. Every content/signer/pause change increments version and emits full policy hash. Enforce expectedVersion to prevent lost updates. Each intent's immutable floors/caps still apply independently. A paused domain cannot be bypassed by a delta.

ConsentExecutor owns usedNonce, nonce consumption and burnNonce. The current registry authority for policyId may burn its own unused nonce on executor; account owner cannot impersonate that authority. Consumption happens only within successful settle. This single state location makes consume/revoke races follow chain ordering. Registry updates never clear usedNonce.

## Account integration and token custody

The governed account holds ERC-20 input. Setup grants the ConsentExecutor a small, bounded allowance using owner/governed configuration; this is separate from the agent's permission to call `settle`. The agent MUST NOT be able to call token approve/transfer, arbitrary external calls or governance configuration. The executor can transferFrom only its registered msg.sender account during an authorized settlement. It must expose no arbitrary withdrawal or general call function.

The account must be able to call executor with the exact intended msg.sender and propagate a failed child call as failed settlement. Prove this in M0 using the current tagged SDK and official Account implementation. If normal account operation requires timelocks, finish account setup and operation holds ahead of quoting or show their duration honestly. A long mandatory delay may make 15-minute Consent Deltas infeasible. Do not shorten upstream timelocks by secretly switching to an unsupported example account. Use sponsor confirmation or report the integration blocked.

V1 does not require atomic allowance setup with swap; it requires atomic settlement using the preconfigured bounded allowance. Remaining account->executor allowance is an explicit custom-contract trust exposure; record it, limit funded balances and revoke it during teardown. Router allowance from executor is temporary and zero after success. Native value is always zero. Restrict tokens to standard ERC-20s; fee-on-transfer, hooks, rebasing and admin-mutable balances are unsupported.

## Storage and events

Executor: intents[id] with hard arrays/status/account; accountIntentNonce[account]; consumedPlan[digest]; usedNonce[policyId][authority][nonce]; pause state if included (pause only, no admin drain). Registry: policies[id] and governance enrollment/recovery configuration.

Events: IntentRegistered(id,account,hardHash,deadline); IntentCancelled(id); PolicyUpdated(id,version,policyHash,signer); NonceBurned(policyId,authority,nonce); DeltaConsumed(planHash,deltaDigest,policyId,authority,nonce); IntentSettled(fields in protocol step 7). No separate successful "approval" event is emitted for a signature merely stored off-chain.

Errors: WrongAccount, UnknownIntent, IntentInactive, InvalidPlan, HardConstraint, PolicyStale, PolicyPaused, InvalidDelta, MissingDelta, DuplicateDelta, NonceUsed, Expired, QuoteStale, PoolMismatch, UnsupportedToken, OutputTooLow, InputMismatch, Reentrancy. Use custom errors with minimal nonsecret context.

## Solidity security rules

Use checks-effects-interactions and nonReentrant on settlement/other fund-touching entrypoints. Check external call success and exact token balance effects. Use SafeERC20; never use tx.origin. Reject zero and self recipients, unsupported signatures and malformed arrays. Replay/intent marks precede token calls and revert with transaction failure. Do not delegatecall a user-selected address. No general upgrade, policy bypass or owner withdrawal path is part of this executor.

Sponsor account owners/recovery can move account assets under upstream governance; ConsentFrontier cannot prevent that or claim protection from malicious root governance. See threat model.
