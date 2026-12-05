// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

library CFTypes {
    struct OutputFloor {
        address token;
        uint256 minAmount;
    }

    struct HardConstraints {
        address account;
        address recipient;
        address tokenIn;
        uint256 absoluteMaxInput;
        uint64 deadline;
        OutputFloor[] outputs;
        uint24[] fees;
        address[] pools;
    }

    struct PolicyRef {
        bytes32 policyId;
        uint64 version;
    }

    struct QuoteEvidence {
        address pool;
        uint256 amountIn;
        uint256 quotedAmountOut;
        uint64 blockNumber;
        bytes32 blockHash;
        uint64 validUntil;
    }

    struct SettlementPlan {
        bytes32 intentId;
        address account;
        address recipient;
        address tokenIn;
        address tokenOut;
        uint256 amountIn;
        uint256 minAmountOut;
        uint24 fee;
        uint160 sqrtPriceLimitX96;
        address router;
        address pool;
        bytes32 callDataHash;
        bytes32 policyRoot;
        bytes32 hardConstraintsHash;
        bytes32 quoteHash;
        uint64 quoteBlock;
        uint64 deadline;
        bytes32 planNonce;
    }

    struct ConsentDelta {
        bytes32 planHash;
        bytes32 policyId;
        uint64 policyVersion;
        address authority;
        uint8 kind;
        address asset;
        uint256 oldValue;
        uint256 newValue;
        uint256 nonce;
        uint64 validAfter;
        uint64 validUntil;
    }

    struct SignedDelta {
        ConsentDelta delta;
        bytes signature;
    }

    struct RequiredAtom {
        bytes32 policyId;
        uint64 policyVersion;
        address authority;
        uint8 kind;
        address asset;
        uint256 oldValue;
        uint256 newValue;
    }

    struct AssetTerm {
        address token;
        bool accepted;
        uint256 invoiceMinimum;
    }

    struct Policy {
        address signer;
        uint64 version;
        bool paused;
        uint256 maxInput;
        AssetTerm[] terms;
        uint24[] allowedFees;
    }
    bytes32 internal constant FLOOR_TYPEHASH = keccak256("OutputFloor(address token,uint256 minAmount)");
    bytes32 internal constant HARD_TYPEHASH = keccak256(
        "HardConstraints(address account,address recipient,address tokenIn,uint256 absoluteMaxInput,uint64 deadline,OutputFloor[] outputs,uint24[] fees,address[] pools)OutputFloor(address token,uint256 minAmount)"
    );
    bytes32 internal constant PLAN_TYPEHASH = keccak256(
        "SettlementPlan(bytes32 intentId,address account,address recipient,address tokenIn,address tokenOut,uint256 amountIn,uint256 minAmountOut,uint24 fee,uint160 sqrtPriceLimitX96,address router,address pool,bytes32 callDataHash,bytes32 policyRoot,bytes32 hardConstraintsHash,bytes32 quoteHash,uint64 quoteBlock,uint64 deadline,bytes32 planNonce)"
    );
    bytes32 internal constant DELTA_TYPEHASH = keccak256(
        "ConsentDelta(bytes32 planHash,bytes32 policyId,uint64 policyVersion,address authority,uint8 kind,address asset,uint256 oldValue,uint256 newValue,uint256 nonce,uint64 validAfter,uint64 validUntil)"
    );
    bytes32 internal constant QUOTE_TYPEHASH = keccak256(
        "QuoteEvidence(address pool,uint256 amountIn,uint256 quotedAmountOut,uint64 blockNumber,bytes32 blockHash,uint64 validUntil)"
    );
    bytes32 internal constant REF_TYPEHASH = keccak256("PolicyRef(bytes32 policyId,uint64 version)");

    function hardHash(HardConstraints memory h) internal pure returns (bytes32) {
        bytes32[] memory outputs = new bytes32[](h.outputs.length);
        for (uint256 i; i < outputs.length; i++) {
            outputs[i] = keccak256(abi.encode(FLOOR_TYPEHASH, h.outputs[i].token, h.outputs[i].minAmount));
        }
        bytes32[] memory fees = new bytes32[](h.fees.length);
        for (uint256 i; i < fees.length; i++) {
            fees[i] = bytes32(uint256(h.fees[i]));
        }
        bytes32[] memory pools = new bytes32[](h.pools.length);
        for (uint256 i; i < pools.length; i++) {
            pools[i] = bytes32(uint256(uint160(h.pools[i])));
        }
        return keccak256(
            abi.encode(
                HARD_TYPEHASH,
                h.account,
                h.recipient,
                h.tokenIn,
                h.absoluteMaxInput,
                h.deadline,
                keccak256(abi.encodePacked(outputs)),
                keccak256(abi.encodePacked(fees)),
                keccak256(abi.encodePacked(pools))
            )
        );
    }
}
