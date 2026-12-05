// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {CFTypes as T} from "../src/CFTypes.sol";
import {PolicyRegistry} from "../src/PolicyRegistry.sol";
import {ConsentExecutor} from "../src/ConsentExecutor.sol";
import {MockToken, MockFactory, MockRouter, MockAccount} from "./Mocks.sol";

interface Vm {
    function addr(uint256) external returns (address);
    function sign(uint256, bytes32) external returns (uint8, bytes32, bytes32);
    function prank(address) external;
    function expectRevert(bytes4) external;
    function expectRevert() external;
    function warp(uint256) external;
    function chainId(uint256) external;
}

contract ConsentExecutorTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    PolicyRegistry registry;
    ConsentExecutor executor;
    MockAccount account;
    MockFactory factory;
    MockRouter router;
    MockToken input;
    MockToken outA;
    MockToken outB;
    address treasury;
    address supplier;
    address security;
    address recipient = address(0xBEEF);
    address poolA;
    address poolB;
    address poolC;
    T.HardConstraints hard;
    bytes32 intentId;

    function setUp() public {
        vm.warp(1900000000);
        treasury = vm.addr(1);
        supplier = vm.addr(2);
        security = vm.addr(3);
        registry = new PolicyRegistry();
        factory = new MockFactory();
        router = new MockRouter();
        account = new MockAccount();
        executor = new ConsentExecutor(registry, address(factory), address(router));
        input = new MockToken("TEST-IN");
        outA = new MockToken("OUT-A");
        outB = new MockToken("OUT-B");
        poolA = factory.add(address(input), address(outA), 500);
        poolB = factory.add(address(input), address(outB), 500);
        poolC = factory.add(address(input), address(outA), 3000);
        T.AssetTerm[] memory terms = new T.AssetTerm[](2);
        terms[0] = T.AssetTerm(address(outA), true, 1000);
        terms[1] = T.AssetTerm(address(outB), false, 1000);
        if (terms[0].token > terms[1].token) (terms[0], terms[1]) = (terms[1], terms[0]);
        uint24[] memory fees = new uint24[](1);
        fees[0] = 500;
        address[3] memory signers = [treasury, supplier, security];
        account.execute(address(registry), abi.encodeCall(registry.enroll, (signers, 100, terms, fees)));
        input.mint(address(account), 10000);
        account.execute(address(input), abi.encodeCall(input.approve, (address(executor), 10000)));
        hard.account = address(account);
        hard.recipient = recipient;
        hard.tokenIn = address(input);
        hard.absoluteMaxInput = 110;
        hard.deadline = uint64(block.timestamp + 1200);
        hard.outputs.push(T.OutputFloor(address(outA), 1000));
        hard.outputs.push(T.OutputFloor(address(outB), 1000));
        if (hard.outputs[0].token > hard.outputs[1].token) {
            T.OutputFloor memory temp = hard.outputs[0];
            hard.outputs[0] = hard.outputs[1];
            hard.outputs[1] = temp;
        }
        hard.fees.push(500);
        hard.fees.push(3000);
        hard.pools.push(poolA);
        hard.pools.push(poolB);
        hard.pools.push(poolC);
        for (uint256 i; i < 3; i++) {
            for (uint256 j = i + 1; j < 3; j++) {
                if (hard.pools[i] > hard.pools[j]) {
                    address t = hard.pools[i];
                    hard.pools[i] = hard.pools[j];
                    hard.pools[j] = t;
                }
            }
        }
        intentId =
            abi.decode(account.execute(address(executor), abi.encodeCall(executor.registerIntent, (hard))), (bytes32));
    }

    function refs() internal view returns (T.PolicyRef[3] memory r) {
        for (uint8 i = 1; i <= 3; i++) {
            r[i - 1] = T.PolicyRef(keccak256(abi.encode(address(account), i)), 1);
        }
    }

    function plan(uint256 amount, bool alternate, uint256 nonce)
        internal
        view
        returns (T.SettlementPlan memory p, T.QuoteEvidence memory q)
    {
        q = T.QuoteEvidence(
            alternate ? poolB : poolA, amount, 1100, 1, bytes32(uint256(111)), uint64(block.timestamp + 600)
        );
        p = T.SettlementPlan(
            intentId,
            address(account),
            recipient,
            address(input),
            alternate ? address(outB) : address(outA),
            amount,
            1000,
            500,
            0,
            address(router),
            q.pool,
            bytes32(0),
            registry.root(address(account)),
            T.hardHash(hard),
            executor.hashQuote(q),
            q.blockNumber,
            q.validUntil,
            bytes32(nonce)
        );
        p.callDataHash = keccak256(executor.swapData(p));
    }

    function signed(T.SettlementPlan memory p, uint8 kind, uint256 nonce) internal returns (T.SignedDelta memory s) {
        T.ConsentDelta memory d = T.ConsentDelta(
            executor.hashPlan(p),
            registry.policyId(address(account), kind),
            1,
            kind == 1 ? treasury : kind == 2 ? supplier : security,
            kind,
            kind == 1 ? address(input) : kind == 2 ? address(outB) : address(0),
            kind == 1 ? 100 : 0,
            kind == 1 ? p.amountIn : kind == 2 ? 1 : p.fee,
            nonce,
            uint64(block.timestamp),
            p.deadline
        );
        (uint8 v, bytes32 r, bytes32 z) = vm.sign(kind, executor.hashDelta(d));
        s = T.SignedDelta(d, abi.encodePacked(r, z, v));
    }

    function submit(T.SettlementPlan memory p, T.QuoteEvidence memory q, T.SignedDelta[] memory ds) internal {
        account.execute(address(executor), abi.encodeCall(executor.settle, (p, refs(), q, ds)));
    }

    function one(T.SettlementPlan memory p) internal returns (T.SignedDelta[] memory ds) {
        ds = new T.SignedDelta[](1);
        ds[0] = signed(p, 1, 7);
    }

    function test_ValidExactPlanSettlesAndClearsRouterAllowance() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        submit(p, q, one(p));
        require(executor.status(intentId) == ConsentExecutor.Status.SETTLED);
        require(input.balanceOf(address(account)) == 9895);
        require(outA.balanceOf(recipient) == 1000);
        require(input.allowance(address(executor), address(router)) == 0);
    }

    function test_DifferentPlanCannotSettleSameIntentTwice() public {
        (T.SettlementPlan memory a, T.QuoteEvidence memory qa) = plan(105, false, 1);
        (T.SettlementPlan memory b, T.QuoteEvidence memory qb) = plan(106, false, 2);
        T.SignedDelta[] memory ds = one(a);
        T.SignedDelta[] memory db = one(b);
        db[0] = signed(b, 1, 8);
        submit(a, qa, ds);
        vm.expectRevert(ConsentExecutor.IntentInactive.selector);
        submit(b, qb, db);
        require(input.balanceOf(address(account)) == 9895);
    }

    function test_MixedPlanApprovalsRevert() public {
        (T.SettlementPlan memory a, T.QuoteEvidence memory qa) = plan(105, true, 1);
        (T.SettlementPlan memory b,) = plan(106, true, 2);
        T.SignedDelta[] memory ds = new T.SignedDelta[](2);
        ds[0] = signed(a, 1, 7);
        ds[1] = signed(b, 2, 8);
        vm.expectRevert(ConsentExecutor.InvalidDelta.selector);
        submit(a, qa, ds);
    }

    function test_MissingApprovalReverts() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = new T.SignedDelta[](0);
        vm.expectRevert(ConsentExecutor.MissingDelta.selector);
        submit(p, q, ds);
    }

    function test_UnnecessaryApprovalReverts() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(90, false, 1);
        T.SignedDelta[] memory ds = one(p);
        vm.expectRevert(ConsentExecutor.ExtraDelta.selector);
        submit(p, q, ds);
    }

    function test_BaseAuthorizedPlanNeedsNoDelta() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(90, false, 1);
        submit(p, q, new T.SignedDelta[](0));
        require(executor.status(intentId) == ConsentExecutor.Status.SETTLED);
    }

    function test_SatisfiedDomainPolicyChangeInvalidatesPlan() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        vm.prank(security);
        registry.setPaused(address(account), 3, 1, false);
        vm.expectRevert(ConsentExecutor.PolicyStale.selector);
        submit(p, q, ds);
    }

    function test_FailedSwapRollsBackIntentNonceAndBalances() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        router.configure(true, false, false);
        vm.expectRevert();
        submit(p, q, ds);
        require(executor.status(intentId) == ConsentExecutor.Status.ACTIVE);
        require(!executor.usedNonce(ds[0].delta.policyId, treasury, 7));
        require(input.balanceOf(address(account)) == 10000);
        require(input.allowance(address(executor), address(router)) == 0);
    }

    function test_OutputBalanceChecksCatchLyingRouter() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        router.configure(false, true, false);
        vm.expectRevert(ConsentExecutor.OutputTooLow.selector);
        submit(p, q, ds);
        require(outA.balanceOf(recipient) == 0);
    }

    function test_ResidualInputRevertsAtomically() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        router.configure(false, false, true);
        vm.expectRevert(ConsentExecutor.InputMismatch.selector);
        submit(p, q, ds);
    }

    function test_BurnedNonceCannotBeUsed() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        vm.prank(treasury);
        executor.burnNonce(ds[0].delta.policyId, 7);
        vm.expectRevert(ConsentExecutor.NonceUsed.selector);
        submit(p, q, ds);
    }

    function test_CancelledIntentCannotSettle() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        account.execute(address(executor), abi.encodeCall(executor.cancelIntent, (intentId)));
        vm.expectRevert(ConsentExecutor.IntentInactive.selector);
        submit(p, q, ds);
    }

    function test_DirectEOABypassRejected() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        vm.expectRevert(ConsentExecutor.WrongAccount.selector);
        executor.settle(p, refs(), q, ds);
    }

    function test_ExpiredPlanRejected() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        vm.warp(p.deadline + 1);
        vm.expectRevert(ConsentExecutor.Expired.selector);
        submit(p, q, ds);
    }

    function test_RecipientCannotBeChangedEvenWithNewSignatures() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        p.recipient = treasury;
        p.callDataHash = keccak256(executor.swapData(p));
        T.SignedDelta[] memory ds = one(p);
        vm.expectRevert(ConsentExecutor.HardConstraint.selector);
        submit(p, q, ds);
    }

    function test_OutputFloorCannotBeWaived() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        p.minAmountOut = 999;
        p.callDataHash = keccak256(executor.swapData(p));
        T.SignedDelta[] memory ds = one(p);
        vm.expectRevert(ConsentExecutor.HardConstraint.selector);
        submit(p, q, ds);
    }

    function test_QuoteCalldataMismatchRejected() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        p.callDataHash = bytes32(uint256(42));
        T.SignedDelta[] memory ds = one(p);
        vm.expectRevert(ConsentExecutor.InvalidPlan.selector);
        submit(p, q, ds);
    }

    function test_InvalidSignatureRejected() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        ds[0].signature = hex"1234";
        vm.expectRevert(ConsentExecutor.InvalidSignature.selector);
        submit(p, q, ds);
    }

    function test_PolicySignerCannotBeImpersonated() public {
        vm.expectRevert(PolicyRegistry.WrongAuthority.selector);
        registry.updateTreasury(address(account), 1, 200);
    }

    function testFuzz_AmountsAboveImmutableCapRevert(uint96 seed) public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(111 + uint256(seed) % 1000000, false, 1);
        T.SignedDelta[] memory ds = one(p);
        vm.expectRevert(ConsentExecutor.HardConstraint.selector);
        submit(p, q, ds);
    }

    function test_SupplierOnlyExceptionSettles() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(99, true, 1);
        T.SignedDelta[] memory ds = new T.SignedDelta[](1);
        ds[0] = signed(p, 2, 12);
        submit(p, q, ds);
        require(outB.balanceOf(recipient) == 1000);
    }

    function test_TwoIndependentExceptionsSettle() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, true, 1);
        T.SignedDelta[] memory ds = new T.SignedDelta[](2);
        ds[0] = signed(p, 1, 13);
        ds[1] = signed(p, 2, 14);
        submit(p, q, ds);
        require(executor.usedNonce(ds[0].delta.policyId, treasury, 13));
        require(executor.usedNonce(ds[1].delta.policyId, supplier, 14));
    }

    function test_SecurityFeeExceptionSettles() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(98, false, 1);
        p.fee = 3000;
        p.pool = poolC;
        q.pool = poolC;
        p.quoteHash = executor.hashQuote(q);
        p.callDataHash = keccak256(executor.swapData(p));
        T.SignedDelta[] memory ds = new T.SignedDelta[](1);
        ds[0] = signed(p, 3, 15);
        submit(p, q, ds);
        require(outA.balanceOf(recipient) == 1000);
    }

    function test_NonceCannotBeReusedOnFreshIntent() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        submit(p, q, one(p));
        intentId =
            abi.decode(account.execute(address(executor), abi.encodeCall(executor.registerIntent, (hard))), (bytes32));
        (p, q) = plan(105, false, 2);
        T.SignedDelta[] memory ds = one(p);
        vm.expectRevert(ConsentExecutor.NonceUsed.selector);
        submit(p, q, ds);
    }

    function test_DuplicateAuthorityDeltaRejected() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, true, 1);
        T.SignedDelta[] memory ds = new T.SignedDelta[](2);
        ds[0] = signed(p, 1, 13);
        ds[1] = signed(p, 1, 14);
        vm.expectRevert(ConsentExecutor.InvalidDelta.selector);
        submit(p, q, ds);
    }

    function test_NoncanonicalHighSSignatureRejected() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        (uint8 v, bytes32 r, bytes32 z) = vm.sign(1, executor.hashDelta(ds[0].delta));
        uint256 n = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141;
        ds[0].signature = abi.encodePacked(r, bytes32(n - uint256(z)), v == 27 ? uint8(28) : uint8(27));
        vm.expectRevert(ConsentExecutor.InvalidSignature.selector);
        submit(p, q, ds);
    }

    // --- P4 C4 negatives: signature domain/chain/signer, consent window, revocation, asset, mutation ---

    function resign(uint256 key, ConsentExecutor ex, T.SignedDelta memory s) internal returns (T.SignedDelta memory) {
        (uint8 v, bytes32 r, bytes32 z) = vm.sign(key, ex.hashDelta(s.delta));
        s.signature = abi.encodePacked(r, z, v);
        return s;
    }

    function test_WrongSignerRejected() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        ds[0] = resign(9, executor, ds[0]);
        vm.expectRevert(ConsentExecutor.InvalidSignature.selector);
        submit(p, q, ds);
    }

    function test_OtherExecutorDomainSignatureRejected() public {
        ConsentExecutor other = new ConsentExecutor(registry, address(factory), address(router));
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        ds[0] = resign(1, other, ds[0]);
        vm.expectRevert(ConsentExecutor.InvalidSignature.selector);
        submit(p, q, ds);
    }

    function test_OtherChainSignatureRejected() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        // Constant restore: under via-ir a local copy of block.chainid may be re-read after the cheatcode.
        require(block.chainid == 31337);
        vm.chainId(1);
        ds[0] = resign(1, executor, ds[0]);
        vm.chainId(31337);
        vm.expectRevert(ConsentExecutor.InvalidSignature.selector);
        submit(p, q, ds);
    }

    function test_ExpiredConsentRejectedBeforePlanDeadline() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        ds[0].delta.validUntil = uint64(block.timestamp + 10);
        ds[0] = resign(1, executor, ds[0]);
        vm.warp(block.timestamp + 11);
        require(block.timestamp < p.deadline);
        vm.expectRevert(ConsentExecutor.Expired.selector);
        submit(p, q, ds);
    }

    function test_NotYetValidConsentRejected() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        ds[0].delta.validAfter = uint64(block.timestamp + 5);
        ds[0] = resign(1, executor, ds[0]);
        vm.expectRevert(ConsentExecutor.Expired.selector);
        submit(p, q, ds);
    }

    function test_PausedPolicyRevokesSignedConsent() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        vm.prank(treasury);
        registry.setPaused(address(account), 1, 1, true);
        vm.expectRevert(ConsentExecutor.PolicyStale.selector);
        submit(p, q, ds);
        (p, q) = plan(105, false, 2);
        T.PolicyRef[3] memory r = refs();
        r[0].version = 2;
        vm.expectRevert(ConsentExecutor.PolicyPaused.selector);
        account.execute(address(executor), abi.encodeCall(executor.settle, (p, r, q, new T.SignedDelta[](0))));
    }

    function test_UnauthorizedOutputAssetRejected() public {
        MockToken outC = new MockToken("OUT-C");
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(99, false, 1);
        p.tokenOut = address(outC);
        p.callDataHash = keccak256(executor.swapData(p));
        vm.expectRevert(ConsentExecutor.HardConstraint.selector);
        submit(p, q, new T.SignedDelta[](0));
    }

    function test_PlanMutatedAfterApprovalRejected() public {
        (T.SettlementPlan memory p, T.QuoteEvidence memory q) = plan(105, false, 1);
        T.SignedDelta[] memory ds = one(p);
        p.minAmountOut = 1050;
        p.callDataHash = keccak256(executor.swapData(p));
        vm.expectRevert(ConsentExecutor.InvalidDelta.selector);
        submit(p, q, ds);
    }
}
