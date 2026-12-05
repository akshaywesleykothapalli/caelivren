# Event eligibility and sponsor integration gates

Verification date: 5 December 2026 IST. Official pages were available through indexed primary-source search; several direct opens failed. The indexed information may lag the Hacker Dashboard. Recheck before submitting. No sponsor integration or eligibility has passed at handoff.

## Event rules

The official [submission guidelines](https://ethglobal.com/events/agenticmarkets/info/details) state a deadline of 6 December 2026, 12:00 EST: 17:00 UTC / 22:30 IST. Select at most three partner prizes. Submit a 2-4 minute demo (>=720p); use human narration, not AI voiceover. Track incremental work and distinguish reused material. Classic requires project work after event start; Continuity requires documented new work. AI assistance must be disclosed with meaningful human contributions; spec-driven submissions must include specifications, prompts and planning artifacts.

Do not assume prior research, generated specs or assets automatically satisfy Classic eligibility. Preserve dates and disclose project-specific pre-event work if any; confirm track with organizer when uncertain. This package records specs created now; it does not establish when every prior artifact was created.

## Official challenge check (summary)

The [official prize directory](https://ethglobal.com/events/agenticmarkets/prizes) lists these relevant conditions:

| Sponsor | Official requirement summary | Decision |
| --- | --- | --- |
| ParticleCS | Latest public SDK/contracts, official addresses and supported network, governed Account; public repo, 2-4 minute allowed/rejected on-chain demo; FEEDBACK.md and Builder Feedback Form | Target |
| ENS | Meaningful ENSv2 identity/discovery; registered resolving Sepolia/Mainnet names, functional data and working live demo | Target |
| Uniswap | Integrate Uniswap stack; public open-source repo, FEEDBACK.md, Developer Feedback Form and code pointers | Target |
| Hedera | DeFi action on Hedera, or independent revenue/cost evidence, or qualifying Continuity work, depending on track | Out of scope |
| Tachi | Deploy and demonstrate an end-to-end application on Bitcoin Signet using Tachi | Out of scope |

These summaries are eligibility checks, not prize promises. Extra networks would expand scope and displace one of the three targets. Do not add cosmetic integrations merely to select more prizes.

## G-PC: ParticleCS acceptance gate

Implementation design: account holds input assets; its governed operation calls ConsentExecutor. Registry/consent checks coexist with Bloxchain's own permission and operation lifecycle. Root configuration denies the agent direct approve/transfer or arbitrary calls.

Evidence required by our release gate: exact installed package versions; release-to-deployment compatibility; official factory/account origin; owner/recovery/roles; permission selectors; operation IDs; successful executor settlement transaction; rejected on-chain agent bypass transaction; logs and explanation showing which layer rejected it. A custom executor revert alone does not prove Bloxchain's target permissions were configured correctly. Also show an actual account-layer forbidden action rejection.

Account creation, queued operations and mandatory delays are integration risks. Complete them first. If unsupported custom account behavior is needed, stop claiming G-PC passed. Sponsor examples and experimental account types must not be substituted without disclosing scope and eligibility uncertainty. [Current account source](https://github.com/PracticalParticle/Bloxchain-Protocol) is the integration authority.

Complete [Bloxchain feedback form](https://forms.gle/DKkTisEkeEeh7nay7) after the actual build, link root FEEDBACK.md and record confirmation in the submission. No form has been submitted by this documentation task.

## G-ENS: ENS acceptance gate

Register buyer and provider names on Sepolia using ENSv2. Resolve actual address/text records via supported library; show the provider endpoint/asset metadata changing discovery behavior. Keep authoritative policy enrollment on-chain. A registered name is not proof the endpoint is honest or its owner is the current policy signer.

Custom records for V1: `com.consentfrontier.endpoint`, `com.consentfrontier.capabilities`, `com.consentfrontier.chainId`, `com.consentfrontier.policyId`. These are our experimental namespace, not a claim of ENSIP compliance. Store machine-readable manifest URI under endpoint only if it passes API safety rules. Review [agent text records](https://docs.ens.domains/ensip/26/) and [payment preferences](https://docs.ens.domains/ensip/31/) before implementing standard equivalents. Standards support is stretch unless implemented exactly.

Capture name registration/resolution evidence, source block, resolver/library version, working live URL and a screen recording. DNS/ENS resolution must work for a judge without local setup. Missing registered names or fixture-only records fail G-ENS.

## G-UNI: Uniswap acceptance gate

V1 uses genuine v3 pool quotes and direct official SwapRouter02 settlement; Trading API is optional. Alternative plans vary approved output asset or allowed pool fee. A simulated quote or custom transfer-only contract cannot pass this gate.

Capture pool/factory/router identities, pinned ABI, quote blocks, recipient/input before/after balances, successful receipt and pool Swap event. Show account->executor->router call path. If test liquidity is absent, seed a disclosed test-token pool through official factory/periphery and describe builder-provided liquidity; do not present it as organic market depth. At least one actual public-testnet swap is required by our product gate even if the sponsor's broader category accepts other stack integrations.

Complete [Uniswap Developer Feedback Form](https://developers.uniswap.org/hackathon-feedback) using actual experience and root FEEDBACK.md; README must point to integration files and verified lines at final commit. No form has been completed here.

## G-REPRO and G-DEMO

Fresh checkout installs pinned versions, compiles, passes all P0 tests and runs the documented scenario. Live URL is externally reachable. Three rehearsals complete, and recorded evidence contains no secrets. Sponsors evaluate final submissions; passing our gates is necessary for our claims, not sufficient to guarantee sponsor selection.

## Network decision

Sepolia is the chosen integration target because official Bloxchain catalog, ENSv2 testing guidance and Uniswap deployments list it (document 16). Cross-stack runtime compatibility, current SDK versions, account delay behavior, token liquidity and RPC access remain unverified. A local fork supports development but is not a public deployment or substitute for live sponsor evidence.
