export const signingTypes = {
  "OutputFloor": [
    {
      "name": "token",
      "type": "address"
    },
    {
      "name": "minAmount",
      "type": "uint256"
    }
  ],
  "HardConstraints": [
    {
      "name": "account",
      "type": "address"
    },
    {
      "name": "recipient",
      "type": "address"
    },
    {
      "name": "tokenIn",
      "type": "address"
    },
    {
      "name": "absoluteMaxInput",
      "type": "uint256"
    },
    {
      "name": "deadline",
      "type": "uint64"
    },
    {
      "name": "outputs",
      "type": "OutputFloor[]"
    },
    {
      "name": "fees",
      "type": "uint24[]"
    },
    {
      "name": "pools",
      "type": "address[]"
    }
  ],
  "PolicyRef": [
    {
      "name": "policyId",
      "type": "bytes32"
    },
    {
      "name": "version",
      "type": "uint64"
    }
  ],
  "QuoteEvidence": [
    {
      "name": "pool",
      "type": "address"
    },
    {
      "name": "amountIn",
      "type": "uint256"
    },
    {
      "name": "quotedAmountOut",
      "type": "uint256"
    },
    {
      "name": "blockNumber",
      "type": "uint64"
    },
    {
      "name": "blockHash",
      "type": "bytes32"
    },
    {
      "name": "validUntil",
      "type": "uint64"
    }
  ],
  "SettlementPlan": [
    {
      "name": "intentId",
      "type": "bytes32"
    },
    {
      "name": "account",
      "type": "address"
    },
    {
      "name": "recipient",
      "type": "address"
    },
    {
      "name": "tokenIn",
      "type": "address"
    },
    {
      "name": "tokenOut",
      "type": "address"
    },
    {
      "name": "amountIn",
      "type": "uint256"
    },
    {
      "name": "minAmountOut",
      "type": "uint256"
    },
    {
      "name": "fee",
      "type": "uint24"
    },
    {
      "name": "sqrtPriceLimitX96",
      "type": "uint160"
    },
    {
      "name": "router",
      "type": "address"
    },
    {
      "name": "pool",
      "type": "address"
    },
    {
      "name": "callDataHash",
      "type": "bytes32"
    },
    {
      "name": "policyRoot",
      "type": "bytes32"
    },
    {
      "name": "hardConstraintsHash",
      "type": "bytes32"
    },
    {
      "name": "quoteHash",
      "type": "bytes32"
    },
    {
      "name": "quoteBlock",
      "type": "uint64"
    },
    {
      "name": "deadline",
      "type": "uint64"
    },
    {
      "name": "planNonce",
      "type": "bytes32"
    }
  ],
  "ConsentDelta": [
    {
      "name": "planHash",
      "type": "bytes32"
    },
    {
      "name": "policyId",
      "type": "bytes32"
    },
    {
      "name": "policyVersion",
      "type": "uint64"
    },
    {
      "name": "authority",
      "type": "address"
    },
    {
      "name": "kind",
      "type": "uint8"
    },
    {
      "name": "asset",
      "type": "address"
    },
    {
      "name": "oldValue",
      "type": "uint256"
    },
    {
      "name": "newValue",
      "type": "uint256"
    },
    {
      "name": "nonce",
      "type": "uint256"
    },
    {
      "name": "validAfter",
      "type": "uint64"
    },
    {
      "name": "validUntil",
      "type": "uint64"
    }
  ]
} as const;
