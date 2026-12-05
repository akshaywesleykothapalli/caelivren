// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20, SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {CFTypes as T} from "./CFTypes.sol";
import {PolicyRegistry} from "./PolicyRegistry.sol";

interface IFactory {
    function getPool(address, address, uint24) external view returns (address);
}

interface IPool {
    function token0() external view returns (address);
    function token1() external view returns (address);
    function fee() external view returns (uint24);
}

interface IRouter {
    struct ExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }
    function exactInputSingle(ExactInputSingleParams calldata p) external payable returns (uint256);
}

contract ConsentExecutor is EIP712, ReentrancyGuard {
    using SafeERC20 for IERC20;
    enum Status {
        NONE,
        ACTIVE,
        SETTLED,
        CANCELLED
    }

    struct Intent {
        T.HardConstraints bounds;
        bytes32 hardHash;
        Status status;
    }
    PolicyRegistry public immutable registry;
    address public immutable router;
    address public immutable factory;
    mapping(bytes32 => Intent) private intents;
    mapping(address => uint256) public accountIntentNonce;
    mapping(bytes32 => bool) public consumedPlan;
    mapping(bytes32 => mapping(address => mapping(uint256 => bool))) public usedNonce;
    error WrongAccount();
    error UnknownIntent();
    error IntentInactive();
    error HardConstraint();
    error InvalidPlan();
    error PolicyStale();
    error PolicyPaused();
    error InvalidDelta();
    error MissingDelta();
    error ExtraDelta();
    error NonceUsed();
    error Expired();
    error PoolMismatch();
    error InputMismatch();
    error OutputTooLow();
    error InvalidSignature();
    event IntentRegistered(bytes32 indexed intentId, address indexed account, bytes32 hardHash, uint64 deadline);
    event IntentCancelled(bytes32 indexed intentId);
    event DeltaConsumed(
        bytes32 indexed planHash, bytes32 deltaDigest, bytes32 policyId, address authority, uint256 nonce
    );
    event NonceBurned(bytes32 indexed policyId, address authority, uint256 nonce);
    event IntentSettled(
        bytes32 indexed intentId,
        bytes32 indexed planHash,
        address account,
        address recipient,
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 amountOut,
        bytes32 policyRoot
    );

    constructor(PolicyRegistry r, address f, address swapRouter) EIP712("ConsentFrontier", "1") {
        if (address(r).code.length == 0 || f.code.length == 0 || swapRouter.code.length == 0) revert InvalidPlan();
        registry = r;
        factory = f;
        router = swapRouter;
    }

    function hashHard(T.HardConstraints memory h) public pure returns (bytes32) {
        return T.hardHash(h);
    }

    function hashPlan(T.SettlementPlan memory p) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(T.PLAN_TYPEHASH, p)));
    }

    function hashDelta(T.ConsentDelta memory d) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(T.DELTA_TYPEHASH, d)));
    }

    function hashQuote(T.QuoteEvidence memory q) public pure returns (bytes32) {
        return keccak256(abi.encode(T.QUOTE_TYPEHASH, q));
    }

    function status(bytes32 id) external view returns (Status) {
        return intents[id].status;
    }

    function registerIntent(T.HardConstraints calldata h) external returns (bytes32 id) {
        if (h.account != msg.sender || !registry.enrolled(msg.sender)) revert WrongAccount();
        if (
            h.recipient == address(0) || h.recipient == h.account || h.recipient == address(this)
                || h.tokenIn == address(0) || h.absoluteMaxInput == 0 || h.deadline <= block.timestamp
                || h.outputs.length == 0 || h.outputs.length > 2 || h.fees.length == 0 || h.fees.length > 2
                || h.pools.length == 0 || h.pools.length > 4
        ) revert HardConstraint();
        for (uint256 i; i < h.outputs.length; i++) {
            if (
                h.outputs[i].token == address(0) || h.outputs[i].token == h.tokenIn || h.outputs[i].minAmount == 0
                    || (i > 0 && h.outputs[i - 1].token >= h.outputs[i].token)
            ) revert HardConstraint();
        }
        for (uint256 i; i < h.fees.length; i++) {
            if (h.fees[i] == 0 || (i > 0 && h.fees[i - 1] >= h.fees[i])) revert HardConstraint();
        }
        for (uint256 i; i < h.pools.length; i++) {
            if (h.pools[i] == address(0) || (i > 0 && h.pools[i - 1] >= h.pools[i])) revert HardConstraint();
        }
        id = keccak256(abi.encode(block.chainid, address(this), h.account, accountIntentNonce[h.account]++));
        Intent storage x = intents[id];
        x.bounds = h;
        x.hardHash = T.hardHash(h);
        x.status = Status.ACTIVE;
        emit IntentRegistered(id, h.account, x.hardHash, h.deadline);
    }

    function cancelIntent(bytes32 id) external {
        Intent storage x = intents[id];
        if (x.status == Status.NONE) revert UnknownIntent();
        if (msg.sender != x.bounds.account) revert WrongAccount();
        if (x.status != Status.ACTIVE) revert IntentInactive();
        x.status = Status.CANCELLED;
        emit IntentCancelled(id);
    }

    function burnNonce(bytes32 id, uint256 nonce) external {
        T.Policy memory p = registry.getPolicy(id);
        if (msg.sender != p.signer) revert WrongAccount();
        if (usedNonce[id][msg.sender][nonce]) revert NonceUsed();
        usedNonce[id][msg.sender][nonce] = true;
        emit NonceBurned(id, msg.sender, nonce);
    }

    function swapData(T.SettlementPlan memory p) public pure returns (bytes memory) {
        return abi.encodeCall(
            IRouter.exactInputSingle,
            (IRouter.ExactInputSingleParams(
                    p.tokenIn, p.tokenOut, p.fee, p.recipient, p.amountIn, p.minAmountOut, p.sqrtPriceLimitX96
                ))
        );
    }

    function preview(T.SettlementPlan calldata p, T.PolicyRef[3] calldata refs, T.QuoteEvidence calldata q)
        external
        view
        returns (T.RequiredAtom[] memory)
    {
        return _check(p, refs, q);
    }

    function settle(
        T.SettlementPlan calldata p,
        T.PolicyRef[3] calldata refs,
        T.QuoteEvidence calldata q,
        T.SignedDelta[] calldata deltas
    ) external nonReentrant returns (uint256 received) {
        if (msg.sender != p.account) revert WrongAccount();
        T.RequiredAtom[] memory atoms = _check(p, refs, q);
        bytes32 planHash = hashPlan(p);
        if (deltas.length < atoms.length) revert MissingDelta();
        if (deltas.length > atoms.length) revert ExtraDelta();
        for (uint256 i; i < atoms.length; i++) {
            _verify(deltas[i], atoms[i], planHash, p.deadline);
        }
        intents[p.intentId].status = Status.SETTLED;
        consumedPlan[planHash] = true;
        for (uint256 i; i < deltas.length; i++) {
            T.ConsentDelta calldata d = deltas[i].delta;
            usedNonce[d.policyId][d.authority][d.nonce] = true;
            emit DeltaConsumed(planHash, hashDelta(d), d.policyId, d.authority, d.nonce);
        }
        IERC20 input = IERC20(p.tokenIn);
        IERC20 output = IERC20(p.tokenOut);
        uint256 accountBefore = input.balanceOf(p.account);
        uint256 executorBefore = input.balanceOf(address(this));
        uint256 recipientBefore = output.balanceOf(p.recipient);
        input.safeTransferFrom(p.account, address(this), p.amountIn);
        if (input.balanceOf(address(this)) != executorBefore + p.amountIn) revert InputMismatch();
        input.forceApprove(router, p.amountIn);
        (bool success, bytes memory result) = router.call(swapData(p));
        if (!success) assembly ("memory-safe") { revert(add(result, 32), mload(result)) }
        input.forceApprove(router, 0);
        uint256 accountAfter = input.balanceOf(p.account);
        if (
            accountAfter > accountBefore || accountBefore - accountAfter != p.amountIn
                || input.balanceOf(address(this)) != executorBefore
        ) revert InputMismatch();
        uint256 recipientAfter = output.balanceOf(p.recipient);
        if (recipientAfter < recipientBefore || recipientAfter - recipientBefore < p.minAmountOut) revert OutputTooLow();
        received = recipientAfter - recipientBefore;
        emit IntentSettled(
            p.intentId, planHash, p.account, p.recipient, p.tokenIn, p.tokenOut, p.amountIn, received, p.policyRoot
        );
    }

    function _check(T.SettlementPlan calldata p, T.PolicyRef[3] calldata refs, T.QuoteEvidence calldata q)
        private
        view
        returns (T.RequiredAtom[] memory atoms)
    {
        Intent storage x = intents[p.intentId];
        if (x.status == Status.NONE) revert UnknownIntent();
        if (x.status != Status.ACTIVE) revert IntentInactive();
        T.HardConstraints storage h = x.bounds;
        if (p.deadline < block.timestamp || p.deadline > h.deadline) revert Expired();
        if (
            p.account != h.account || p.recipient != h.recipient || p.tokenIn != h.tokenIn || p.tokenOut == p.tokenIn
                || p.amountIn == 0 || p.amountIn > h.absoluteMaxInput || p.hardConstraintsHash != x.hardHash
                || p.sqrtPriceLimitX96 != 0
        ) revert HardConstraint();
        bool validOutput;
        for (uint256 i; i < h.outputs.length; i++) {
            if (h.outputs[i].token == p.tokenOut) {
                validOutput = true;
                if (p.minAmountOut < h.outputs[i].minAmount) revert HardConstraint();
            }
        }
        if (!validOutput) revert HardConstraint();
        bool validFee;
        for (uint256 i; i < h.fees.length; i++) {
            if (h.fees[i] == p.fee) validFee = true;
        }
        bool validPool;
        for (uint256 i; i < h.pools.length; i++) {
            if (h.pools[i] == p.pool) validPool = true;
        }
        if (
            !validFee || !validPool || p.router != router
                || IFactory(factory).getPool(p.tokenIn, p.tokenOut, p.fee) != p.pool
        ) {
            revert PoolMismatch();
        }
        IPool pool = IPool(p.pool);
        (address a, address b) = p.tokenIn < p.tokenOut ? (p.tokenIn, p.tokenOut) : (p.tokenOut, p.tokenIn);
        if (pool.token0() != a || pool.token1() != b || pool.fee() != p.fee) revert PoolMismatch();
        if (
            keccak256(swapData(p)) != p.callDataHash || hashQuote(q) != p.quoteHash || q.pool != p.pool
                || q.amountIn != p.amountIn || q.quotedAmountOut < p.minAmountOut || q.blockNumber != p.quoteBlock
                || q.validUntil < p.deadline
        ) revert InvalidPlan();
        // Quote block/hash are committed provenance only. Exact economics and deadlines enforce safety.
        if (registry.root(p.account) != p.policyRoot) revert PolicyStale();
        T.Policy[3] memory policies;
        for (uint8 d = 1; d <= 3; d++) {
            bytes32 id = registry.policyId(p.account, d);
            policies[d - 1] = registry.getPolicy(id);
            if (refs[d - 1].policyId != id || refs[d - 1].version != policies[d - 1].version) revert PolicyStale();
            if (policies[d - 1].paused) revert PolicyPaused();
        }
        bool found;
        bool accepted;
        for (uint256 i; i < policies[1].terms.length; i++) {
            if (policies[1].terms[i].token == p.tokenOut) {
                found = true;
                accepted = policies[1].terms[i].accepted;
                if (p.minAmountOut < policies[1].terms[i].invoiceMinimum) revert HardConstraint();
            }
        }
        if (!found) revert HardConstraint();
        bool feeAllowed;
        for (uint256 i; i < policies[2].allowedFees.length; i++) {
            if (policies[2].allowedFees[i] == p.fee) feeAllowed = true;
        }
        atoms = new T.RequiredAtom[](3);
        uint256 count;
        if (p.amountIn > policies[0].maxInput) {
            atoms[count++] = T.RequiredAtom(
                refs[0].policyId,
                policies[0].version,
                policies[0].signer,
                1,
                p.tokenIn,
                policies[0].maxInput,
                p.amountIn
            );
        }
        if (!accepted) {
            atoms[count++] = T.RequiredAtom(
                refs[1].policyId, policies[1].version, policies[1].signer, 2, p.tokenOut, 0, 1
            );
        }
        if (!feeAllowed) {
            atoms[count++] =
                T.RequiredAtom(refs[2].policyId, policies[2].version, policies[2].signer, 3, address(0), 0, p.fee);
        }
        assembly ("memory-safe") { mstore(atoms, count) }
    }

    function _verify(T.SignedDelta calldata signed, T.RequiredAtom memory a, bytes32 planHash, uint64 deadline)
        private
        view
    {
        T.ConsentDelta calldata d = signed.delta;
        if (
            d.planHash != planHash || d.policyId != a.policyId || d.policyVersion != a.policyVersion
                || d.authority != a.authority || d.kind != a.kind || d.asset != a.asset || d.oldValue != a.oldValue
                || d.newValue != a.newValue
        ) revert InvalidDelta();
        if (
            d.validAfter > block.timestamp || d.validUntil < block.timestamp || d.validUntil > deadline
                || d.validUntil < d.validAfter || d.validUntil - d.validAfter > 900
        ) revert Expired();
        if (usedNonce[d.policyId][d.authority][d.nonce]) revert NonceUsed();
        (address signer, ECDSA.RecoverError err,) = ECDSA.tryRecover(hashDelta(d), signed.signature);
        if (err != ECDSA.RecoverError.NoError || signer != a.authority) revert InvalidSignature();
    }
}
