# Caelivren demo script (2–4 minutes, human narration)

This script records only what has been verified. Every on-chain claim links a Sepolia transaction listed in `evidence/P5-sponsor-matrix.md`. Test assets only. Narrate in your own voice: the event rules require human narration, not an AI voiceover.

## Before recording

Public read-only demo: https://caelivren-supplier.pages.dev/. It performs live ENS discovery, quotes and policy evaluation and shows canonical allowed, cancelled and rejected transactions. Change the prospective amount to demonstrate fresh quotes and exact exceptions. The full wallet-enabled application remains local.

1. `npm run dev -- --port 3010`, then open http://localhost:3010 in the browser that has MetaMask.
2. **Integration checks** → check that the banner reads "Sponsor gates verified on public Sepolia, test assets only." and that all four gates show ● verified. This status is re-read from chain on each load.
3. Decide which path to record:
   - **Path A (no new writes):** walk through the recorded settlement and its proofs.
   - **Path B (live run):** panel 05 → **Start a new intent**, then steps 1–6 again. This needs new Sepolia writes and test WETH: wrap/transfer 0.00015, registerIntent, approve, settle, plus the Treasury signature. Approve those writes before recording. Review fresh simulation and gas estimates before any wallet submission.
4. Open these Etherscan tabs:
   - account creation `0x471e94d9…8ac6`
   - 6b rejection `0xfb2a44fe…0aa9`
   - settlement `0xa7010ef9…9141`
   - revocation `0x426caa39…254a`

## Script

| Time | Screen | Say (paraphrase in your own words) | Proof |
|---|---|---|---|
| 0:00–0:20 | Consent workspace (fixture, labelled SYNTHETIC) | "An agent must pay a supplier. Treasury, supplier and security each have their own rules. Some plans need an exception — and that exception should be the smallest possible, tied to one exact plan." | Fixture only; say so |
| 0:20–0:45 | Fixture alternatives + exact plan review | "Caelivren compares bounded candidates, shows which authorities each needs, and never claims a global optimum." | Fixture; solver in src/protocol/solver.ts |
| 0:45–1:05 | Integration checks → gate list; panel 04 | "This is live Sepolia. The treasury is a Bloxchain governed account. The supplier is found through ENSv2: caelivren-supplier.eth resolves, block-pinned, and fails closed. The public HTTPS manifest is validated against the ENS record." | /api/gates; R4-PUBLIC-MANIFEST.md |
| 1:05–1:35 | Panel 05 steps 2–4 (recorded run or Path B) | "The intent fixes recipient, input cap 0.0002 WETH and output floor 6 USDC. Fresh Uniswap quotes give two plans. The 0.30% pool needs only the Treasury's consent to spend 0.00015 instead of 0.0001; the 0.05% pool would also need Security." | registerIntent `0xdb81ed83…fb96`; quote block 12276404 |
| 1:35–2:00 | Panel 05 step 5 | "The Treasury signs one delta — max input 0.0001 → 0.00015 — bound to this plan hash, single-use, 15-minute window. The same consent on a different plan, or a widened value, is refused by the contract." | eth_call: InvalidDelta; P4-live-refusals.json |
| 2:00–2:30 | Panel 05 step 6 + Etherscan settlement | "The owner signs, the broadcaster submits through the governed account. The supplier receives 7.014287 USDC via the Uniswap 0.30% pool. Approvals return to zero." | `0xa7010ef9…9141` |
| 2:30–2:55 | Panel 03 rows 6a/6b/6d/7 + Etherscan 6b | "The account itself refuses what is not granted: altered parameters, a submission without the broadcaster role, a replay, and enroll after we revoked it." | `0x6d7446e5…8713`, `0xfb2a44fe…0aa9`, `0xcb62913a…97ee`, `0x426caa39…254a` |
| 2:55–3:15 | Etherscan settlement → replay | "Replaying the settled plan is refused: one settlement per intent." | IntentInactive (P4-live-refusals.json) |
| 3:15–3:30 | README limitations | "Testnet tokens, unaudited contracts, one owner holds all role wallets for this demo." | README |

## Do not say

- That the frontier is a global optimum.
- That the supplier is an independent party: both ENS names are owned by the project owner.
- That the full wallet-enabled application is publicly hosted. The public read-only live discovery demo and supplier manifest are hosted on Cloudflare Pages.
- That the eth_call refusals were mined failures. Only 6a, 6b and 6d are mined rejections.
- That anything ran on mainnet or used real funds.

## Fallback

If Sepolia or the RPC is down during recording:
- Show the Etherscan receipts above with their timestamps.
- Use the fixture workspace only to explain the concept, labelled as fixture.

Never present fixture output as settlement.
