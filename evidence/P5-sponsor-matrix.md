# P5 — Sponsor requirement to evidence matrix

Historical 5 December snapshot. See [current sponsor qualification review](SPONSOR-ELIGIBILITY.md) for the 6 December public demo, repository visibility and remaining requirements.

Date: 5 December 2026. Network: Ethereum Sepolia (11155111). Test assets only.

## Requirement source

The requirement summaries come from docs/12-Sponsor-Integration.md. That document was written on 5 December 2026 from the indexed official pages:
- https://ethglobal.com/events/agenticmarkets/prizes
- https://ethglobal.com/events/agenticmarkets/info/details

During P5, both pages returned HTTP 403 (Cloudflare bot check) to the agent's fetch and to its built-in browser. The agent did not bypass that check. **The user must recheck the current rules on the authenticated Hacker Dashboard before submitting.**

Recorded deadline: 6 December 2026, 12:00 EST (17:00 UTC / 22:30 IST).

## Live public proofs

All of these were verified from chain reads (Etherscan: `https://sepolia.etherscan.io/tx/<hash>`).

| Item | Transaction / address | Block | Evidence |
|---|---|---|---|
| Bloxchain BasicAccount created (official factory) | account `0xd23036Ce512D177D03268aea8d35e1202B98494b`, tx `0x471e94d908437b2dbe7e7a743ca5e58facb3c4f68a02d08e5b177a889d0f8ac6` | 12275093 | evidence/account-creation.json |
| PolicyRegistry deployed | `0x045e4db6b4251a36aabbe08d3e9172d54121aaf8`, tx `0xb04161bb…87a0` | 12275184 | evidence/governed-setup.json |
| ConsentExecutor deployed (runtime = artifact; wired to the Uniswap factory and router) | `0x40c7d1cce7f76d5b168c90fe1b519edaf78c7af6`, tx `0xf6ebb683…386f` | 12275191 | evidence/governed-setup.json |
| Guard: 4 functions registered, 1 whitelisted target each | `0xf55c19fe6411f80a55ccfdf2adca42e3ac927fed09a6d6dd659fdc10cd66c4d2` | 12275247 | governed-setup.json |
| Roles: OWNER sign-only, BROADCASTER execute-only | `0xb18dc0b01e39718c22111ccb8e3d715ba595266c881294eecd3faee3a80b9a57` | 12275339 | governed-setup.json |
| **Account-layer rejection:** altered params with the original signature | `0x6d7446e5c3d6fee34b75e43938c9e57abc7f229ee18cd2654ba2a8dab4658713` | 12275348 | governed-setup.json enroll6a |
| **Account-layer rejection:** owner submits without the broadcaster role (NoPermission) | `0xfb2a44fec1f8e8d672bd756d38c82c9dca0ebe7d808700808513dd8b76d90aa9` | 12275352 | enroll6b |
| Allowed governed operation: enroll | `0x6d11125a048a4d13d43d32e76481ab769c5f70bea0b16353c7c787abb5ac2a5b` | 12275531 | enroll6c |
| **Account-layer rejection:** replay of a consumed signature (InvalidNonce) | `0xcb62913ad2c8d4dcfa0252223bace65c39a93e88a9148c6973fb1a66c42197ee` | 12275545 | enroll6d |
| ENSv2 caelivren-treasury.eth registered, addr record → account | register `0xfa38b3978deda07558d87b5486ce6ab0d84d8cfe0a5f99374ba3794b4bda3606`, addr `0x451eb4274a5572f812b789860fbb409848dd35d0a048d78ce9505d880d332465` | 12275625 / 12275641 | evidence/ens-registration.json |
| ENSv2 caelivren-supplier.eth registered, addr record + `com.caelivren.endpoint` text record | register `0xf57375d44b8be3edf77bc7647a17c308a60cc636ba8c13aa2f4b0450a19fe474`, addr `0x61e8f530…4459`, text `0xb2439780…f8ee` | 12275655–12275667 | ens-registration.json, ensv2-resolution.json |
| Intent registered via governed account (supplier = ENS-resolved address) | `0xdb81ed83448eb91595ad24b65ae6c711540526c9d82e88a6c45c2a794dccfb96` | 12276395 | evidence/governed-swap.json |
| Exact-amount WETH approval via governed account | `0x076a31f1c288a52cd0154c2ffd00c16950e25e5ce1a87efedc3877a27810d39e` | 12276402 | governed-swap.json |
| **Governed Uniswap v3 settlement** (plan-bound Treasury consent; 0.00015 WETH → 7.014287 USDC; Swap event from pool 0x6Ce0…9b50) | `0xa7010ef91535393fbdf137b16a613c2d578e735988b820ae5dc3f4ce7ae79141` | 12276420 | governed-swap.json |
| Permission revocation R1 (enroll removed) | `0x426caa39169728585a050c274bdaa218fb54f25f0e587f6bb7addb793afa254a` | 12276576 | governed-setup.json revoke |
| Read-only refusal matrix against the deployed executor (10/10) | eth_call at 12276419 and latest | — | evidence/P4-live-refusals.json |

## Matrix

Code pointers are at commit c1681d3 or later.

| Sponsor requirement (docs/12 summary) | Status | Evidence | Code | Gap |
|---|---|---|---|---|
| **ParticleCS/Bloxchain:** latest public SDK/contracts, official addresses, supported network | Met | @bloxchain/sdk 2.0.2, @bloxchain/contracts 2.0.0; official catalog factory; Sepolia; evidence/integration-preflight.json, account-creation.json | src/adapters/bloxchain.ts | Recheck the "latest" versions on npm on submission day |
| Bloxchain: governed account used for real operations | Met | guard, role, enroll, registerIntent, approve, settle and revoke all ran as owner-signed, broadcaster-submitted meta-transactions | src/setup/governed.ts:40 (guardRequest), :45 (roleRequest), :52 (revokeRequest), :68 (callRequest) | — |
| Bloxchain: allowed **and** rejected on-chain actions | Met | 6c allowed; 6a, 6b, 6d mined rejections; revoked-permission refusal by eth_call | src/components/GovernedSetup.tsx | — |
| Bloxchain: public repo | **Not met** | repository has no git remote | — | User must create a public repo and push (needs explicit approval) |
| Bloxchain: 2–4 min demo video showing allowed/rejected | **Not met** | DEMO.md script ready | — | User records it with human narration |
| Bloxchain: FEEDBACK.md + Builder Feedback Form (https://forms.gle/DKkTisEkeEeh7nay7) | Partial | FEEDBACK.md updated with observed issues (draft; the user must review it) | — | User submits the form |
| **ENS:** meaningful ENSv2 identity/discovery | Met (with caveat) | supplier name resolved, block-pinned and fail-closed, becomes the immutable intent recipient; endpoint text record validated | src/ens/resolve.ts:28 (resolveProvider), :20 (checkEndpoint); src/components/GovernedSwap.tsx:82 | Both names are owned by the project owner (demo arrangement, not independent supplier identity) |
| ENS: registered, resolving Sepolia names with functional data | Met | 2 names, addr + text records; /api/gates re-resolves them live | src/ens/config.ts; app/api/gates/route.ts | Resolver provenance not independently verified |
| ENS: working live demo | **Not met** | app runs only on 127.0.0.1:3010; the endpoint text record is a localhost URL | — | Needs a hosted URL and, ideally, an updated endpoint record (new ENS write) |
| **Uniswap:** integrate the Uniswap stack | Met | v3 factory/QuoterV2 quotes at a pinned block; settlement via official SwapRouter02 inside ConsentExecutor; pool Swap event | src/swap/live.ts:49 (candidates); contracts/src/ConsentExecutor.sol:177 (settle), :222 (_check) | Trading API not used (optional) |
| Uniswap: public open-source repo + code pointers | Partial | pointers in README | — | Public repo + license needed |
| Uniswap: FEEDBACK.md + Developer Feedback Form (https://developers.uniswap.org/hackathon-feedback) | Partial | FEEDBACK.md updated | — | User submits the form |
| Event: AI-assistance disclosure with meaningful human contributions | Met (record) | AI-ASSISTANCE.md, with per-phase user contributions | — | The organizer judges whether the contribution is enough |
| Event: specifications/prompts/planning artifacts included | Met | docs/, deliverables/, evidence/REQUEST-AND-PLAN.md, phase evidence | — | — |
| Event: Classic track (work after event start) | Unverified | git history dates | — | User confirms the track and discloses pre-event work |

## Verdict

**Conditional.**
- **Done:** the technical integration gates (Bloxchain governed account with allowed and rejected actions, ENSv2 names and resolution, a Uniswap governed swap) have live public proof.
- **Blocked on the user:** the submission requirements need user actions that the agent must not perform without explicit authorization — a public repo push, a hosted live URL, a narrated video, and the feedback forms.
