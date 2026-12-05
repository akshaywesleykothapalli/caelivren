# Historical documentation-only build report

This report describes the original pre-implementation export edition, whose DOCX/PDF now live in archive/. See ../PROGRESS.md for subsequent implementation evidence and ../evidence/rename-checks.json for the Caelivren rename.

# Documentation build and verification report

Date: 5 December 2026, Asia/Kolkata.

## Files delivered

22 modular Markdown chapters plus README and implementation instructions; five machine-readable specification artifacts (EIP-712 types, JSON Schema, OpenAPI, SQLite DDL and solver fixtures); editable SVG architecture diagram and PNG preview; five unfilled evidence/contribution/feedback/interview templates; task direction and source verification notes; consolidated Markdown, DOCX and 58-page PDF; complete ZIP archive.

## Checks actually completed

- 35 documentation-only checks passed: JSON parsing and local reference resolution, SQLite DDL executed in memory (10 tables), synthetic fixture inclusion-minimal/Pareto expectations independently recomputed, canonical signing type strings compared, chapter count and local Markdown links checked.
- Native DOCX structure checked: 22 source chapter headings plus contents, editable paragraphs/tables, 25 external hyperlink targets, page-number field and embedded diagram.
- DOCX rendered with bundled LibreOffice; all 58 final pages visually inspected at native 100-dpi raster size. No clipping, overlap, missing glyphs or blank pages observed. Source-register wording was corrected; the final re-render changed only page 55, which was reinspected. All other pages were pixel-identical to the reviewed rendering.
- Final PDF extracted successfully; 58 nonempty pages, key protocol/security/chapter text present, no replacement-character glyphs detected.
- Archive content and CRC verified after packaging. File digest manifest is included in deliverables/FILE-MANIFEST.json.

## What these checks do not establish

No application, contracts or chain adapter was implemented, compiled, deployed or tested. No TypeScript/Solidity hash vectors were generated or validated. No cryptographic signature, live ENS registration, governed-account transaction or Uniswap settlement was performed. No performance benchmark, security audit, customer interview or sponsor form submission occurred.

JSON specifications were checked for parsing/references and internal consistency; no third-party OpenAPI/JSON Schema conformance validator was available in the bundled runtime. SQLite DDL validity does not prove the future application's migrations or persistence behavior. Synthetic solver checks validate the expected examples, not a product implementation.

## Source and dependency limits

Official primary sources were inspected with indexed-retrieval limitations documented in chapter 21. Exact latest npm versions and runtime bytecode remain unverified because terminal registry/raw-GitHub requests failed DNS resolution. M0 requires current tagged SDK/ABI/deployment compatibility, actual account roles/delays, registered ENSv2 names and real test liquidity. Sponsor eligibility, customer demand and originality remain conditional/unvalidated.

Additional official ABI check: [Uniswap IV3SwapRouter](https://github.com/Uniswap/swap-router-contracts/blob/main/contracts/interfaces/IV3SwapRouter.sol) confirms the proposed seven-field exactInputSingle parameter tuple; that interface has no deadline field. This is a source check, not verification of deployed bytecode.

## Immediate implementation handoff

Start M0 in docs/15-Implementation-Roadmap.md. Build shared types/hash parity next, then verifier and bounded solver. Do not replace precise plan-bound consents with session-wide role toggles. Preserve the source package and record actual human contributions, prompts, incremental commits and test results during implementation.
