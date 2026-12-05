// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IRouter} from "../src/ConsentExecutor.sol";

// LOCAL TEST ONLY. None of these contracts qualify as Bloxchain or Uniswap integrations.
contract MockToken is ERC20 {
    constructor(string memory n) ERC20(n, n) {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract MockPool {
    address public immutable token0;
    address public immutable token1;
    uint24 public immutable fee;

    constructor(address a, address b, uint24 f) {
        (token0, token1) = a < b ? (a, b) : (b, a);
        fee = f;
    }
}

contract MockFactory {
    mapping(bytes32 => address) private pools;

    function key(address a, address b, uint24 fee) private pure returns (bytes32) {
        return a < b ? keccak256(abi.encode(a, b, fee)) : keccak256(abi.encode(b, a, fee));
    }

    function add(address a, address b, uint24 fee) external returns (address p) {
        p = address(new MockPool(a, b, fee));
        pools[key(a, b, fee)] = p;
    }

    function getPool(address a, address b, uint24 fee) external view returns (address) {
        return pools[key(a, b, fee)];
    }
}

contract MockRouter is IRouter {
    bool public fail;
    bool public underpay;
    bool public leaveInput;

    function configure(bool a, bool b, bool c) external {
        fail = a;
        underpay = b;
        leaveInput = c;
    }

    function exactInputSingle(ExactInputSingleParams calldata p) external payable returns (uint256 amount) {
        require(!fail, "MOCK_SWAP_FAILED");
        IERC20(p.tokenIn).transferFrom(msg.sender, address(this), leaveInput ? p.amountIn - 1 : p.amountIn);
        amount = underpay ? p.amountOutMinimum - 1 : p.amountOutMinimum;
        MockToken(p.tokenOut).mint(p.recipient, amount);
    }
}

contract MockAccount {
    address public immutable owner;

    constructor() {
        owner = msg.sender;
    }

    function execute(address target, bytes calldata data) external returns (bytes memory result) {
        require(msg.sender == owner, "MOCK_OWNER_ONLY");
        bool success;
        (success, result) = target.call(data);
        if (!success) assembly ("memory-safe") { revert(add(result, 32), mload(result)) }
    }
}
