# Sponsor qualification review — 6 December 2026

Official sources: [Agentic Markets prize qualifications](https://ethglobal.com/events/agenticmarkets/prizes), [event submission guidelines](https://ethglobal.com/events/agenticmarkets/info/details), [event rules](https://ethglobal.com/rules). The public indexed rules were checked on 6 December. Direct open was unavailable. The owner confirmed Classic / From Scratch. Confirm the official kickoff and truthfully disclose any earlier project-specific work; no eligibility guarantee is made.

Deadline: 12:00 EST / 17:00 UTC / 22:30 IST, 6 December 2026. Submission and partner selection remain the owner's responsibility.

| Sponsor | Technical evidence | Remaining qualification |
| --- | --- | --- |
| ParticleCS / Bloxchain — Best Governed Agentic App | Current public SDK 2.0.2 and contracts 2.0.0 verified on npm; official catalog updated 2 December 2026 and factory/implementation addresses match; Sepolia governed account, allowed settlement, rejected wrong-role submission, verified cancellation; live demo evidence below | Public repository after privacy review; owner-reviewed FEEDBACK.md and Builder Feedback Form; 2–4 minute human-narrated video showing allowed and rejected action; note form completion in submission |
| Uniswap — Build with Uniswap (general category) | Two genuine v3 WETH/USDC pools, official factory/quoter/router, governed swap of 0.00015 WETH to 7.014287 test USDC, direct receipt and live prospective quotes | Public MIT repository after privacy review; owner-reviewed FEEDBACK.md and Developer Feedback Form; actual integration references |
| ENS — Best Integration of AI Agents with ENSv2 | Both names resolve; supplier identity and endpoint affect real discovery; public HTTPS manifest; free public interactive demo at https://caelivren-supplier.pages.dev/ | Provide working demo URL; judges assess whether identity and agent role meet prize criteria. Public demo is read-only prospective discovery, with finalized historical receipts. Full wallet-enabled workflow remains local. |
| Hedera and Tachi | No integration | Do not select these sponsor prizes. |

## Current technical qualification

See [updated technical audit](SPONSOR-TECHNICAL-AUDIT.md) for verified actual hosted AI inference, sponsor-specific contract and line references, on-chain receipts, optional ENS records and exclusions. The entries below describe the prior static deployment, not the current five-file deployment.

## Live public demo

Cloudflare Pages production deployment succeeded. Four public assets were uploaded (HTML, CSS, compiled JS, unchanged 386-byte manifest). No private repository, SQLite database, protected wallet or credentials uploaded.

- Browser verified at block 12281138: both ENS names and manifest resolved; two live candidates, 0.05% quote 7.001726 and 0.3% quote 7.002849 test USDC for 0.00015 WETH. Solver selected 0.3% with Treasury exception only.
- Changed input to 0.00018 WETH, refreshed at block 12281139: quotes recalculated to 8.402068 and 8.403413 test USDC, and exact Treasury exception changed to 0.00018.
- Entered 0.00021 WETH: rejected above the immutable 0.0002 cap.
- Finalized proofs display SETTLED (7.014287 test USDC), CANCELLED, and a REVERTED wrong-role account action with actual explorer links.
- Re-ran the published manifest validator after deployment: finalized block 12281077, manifest digest 0x73cf0ecd6ac1077547b06b248b44f66d70c905a77aaa3540b2af782d6304ed50; endpoint matches and terms correct.
- 157 tests, TypeScript, production build and zero npm audit findings. Public demo uses the original live solver and no transaction submission.
- No new public wallet transaction needed. Build: npm run build:public-demo.

## Submission links and feedback preparation

Repository https://github.com/akshaywesleykothapalli/caelivren — currently PRIVATE at owner's request; MIT license and source pushed previously. The local privacy-review branch removes the protected wallet address and prior identity from reachable history and retains wallet protection through its hash. Main and origin/main remain unchanged. Before changing visibility, obtain explicit approval for the reviewed history replacement and public release. The owner should review the generic, truthful AI-assistance disclosure and prior-work chronology.

Feedback document: https://github.com/akshaywesleykothapalli/caelivren/blob/main/FEEDBACK.md (will be publicly accessible after release).

Bloxchain form: https://forms.gle/DKkTisEkeEeh7nay7.
Uniswap form: https://developers.uniswap.org/hackathon-feedback.
Both forms require the repository/file links and actual builder feedback. Draft observations have been consolidated in FEEDBACK.md. No forms submitted. The owner must review the content, then submit and record confirmation. The 2–4 minute demo should show the live ENS quote preview plus original allowed and rejected account actions; no new wallet operations are required.
