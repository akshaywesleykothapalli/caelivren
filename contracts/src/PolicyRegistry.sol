// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {CFTypes as T} from "./CFTypes.sol";

contract PolicyRegistry {
    error InvalidPolicy();
    error WrongAuthority();
    error PolicyStale();
    error AlreadyEnrolled();
    mapping(bytes32 => T.Policy) private policies;
    mapping(address => bool) public enrolled;
    event PolicyUpdated(bytes32 indexed policyId, uint64 version, address signer);

    function policyId(address account, uint8 domain) public pure returns (bytes32) {
        return keccak256(abi.encode(account, domain));
    }

    function getPolicy(bytes32 id) external view returns (T.Policy memory) {
        return policies[id];
    }

    function enroll(address[3] calldata signers, uint256 maxInput, T.AssetTerm[] calldata terms, uint24[] calldata fees)
        external
    {
        if (enrolled[msg.sender]) revert AlreadyEnrolled();
        if (msg.sender.code.length == 0 || maxInput == 0) revert InvalidPolicy();
        for (uint8 i; i < 3; i++) {
            if (signers[i] == address(0) || signers[i] == msg.sender || signers[i].code.length != 0) revert InvalidPolicy();
            for (uint8 j; j < i; j++) {
                if (signers[i] == signers[j]) revert InvalidPolicy();
            }
        }
        enrolled[msg.sender] = true;
        for (uint8 d = 1; d <= 3; d++) {
            T.Policy storage p = policies[policyId(msg.sender, d)];
            p.signer = signers[d - 1];
            p.version = 1;
            emit PolicyUpdated(policyId(msg.sender, d), 1, p.signer);
        }
        policies[policyId(msg.sender, 1)].maxInput = maxInput;
        _setTerms(policies[policyId(msg.sender, 2)], terms);
        _setFees(policies[policyId(msg.sender, 3)], fees);
    }

    function updateTreasury(address account, uint64 expectedVersion, uint256 maxInput) external {
        if (maxInput == 0) revert InvalidPolicy();
        T.Policy storage p = _owned(account, 1, expectedVersion);
        p.maxInput = maxInput;
        _bump(account, 1, p);
    }

    function updateSupplier(address account, uint64 expectedVersion, T.AssetTerm[] calldata terms) external {
        T.Policy storage p = _owned(account, 2, expectedVersion);
        _setTerms(p, terms);
        _bump(account, 2, p);
    }

    function updateSecurity(address account, uint64 expectedVersion, uint24[] calldata fees) external {
        T.Policy storage p = _owned(account, 3, expectedVersion);
        _setFees(p, fees);
        _bump(account, 3, p);
    }

    function setPaused(address account, uint8 domain, uint64 expectedVersion, bool paused) external {
        T.Policy storage p = _owned(account, domain, expectedVersion);
        p.paused = paused;
        _bump(account, domain, p);
    }

    function rotateSigner(address account, uint8 domain, uint64 expectedVersion, address next) external {
        T.Policy storage p = _owned(account, domain, expectedVersion);
        if (next == address(0) || next == account || next.code.length != 0) revert InvalidPolicy();
        for (uint8 i = 1; i <= 3; i++) {
            if (i != domain && policies[policyId(account, i)].signer == next) revert InvalidPolicy();
        }
        p.signer = next;
        _bump(account, domain, p);
    }

    function root(address account) external view returns (bytes32) {
        bytes32[3] memory hashes;
        for (uint8 d = 1; d <= 3; d++) {
            bytes32 id = policyId(account, d);
            hashes[d - 1] = keccak256(abi.encode(T.REF_TYPEHASH, id, policies[id].version));
        }
        return keccak256(abi.encodePacked(hashes));
    }

    function _owned(address account, uint8 domain, uint64 expected) private view returns (T.Policy storage p) {
        if (domain < 1 || domain > 3) revert InvalidPolicy();
        p = policies[policyId(account, domain)];
        if (msg.sender != p.signer) revert WrongAuthority();
        if (p.version != expected) revert PolicyStale();
    }

    function _bump(address account, uint8 domain, T.Policy storage p) private {
        p.version++;
        emit PolicyUpdated(policyId(account, domain), p.version, p.signer);
    }

    function _setTerms(T.Policy storage p, T.AssetTerm[] calldata terms) private {
        if (terms.length == 0 || terms.length > 2) revert InvalidPolicy();
        delete p.terms;
        for (uint256 i; i < terms.length; i++) {
            if (
                terms[i].token == address(0) || terms[i].invoiceMinimum == 0
                    || (i > 0 && terms[i - 1].token >= terms[i].token)
            ) {
                revert InvalidPolicy();
            }
            p.terms.push(terms[i]);
        }
    }

    function _setFees(T.Policy storage p, uint24[] calldata fees) private {
        if (fees.length > 2) revert InvalidPolicy();
        delete p.allowedFees;
        for (uint256 i; i < fees.length; i++) {
            if (fees[i] == 0 || (i > 0 && fees[i - 1] >= fees[i])) revert InvalidPolicy();
            p.allowedFees.push(fees[i]);
        }
    }
}
