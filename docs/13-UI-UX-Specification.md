# UI and UX specification

## Design intent

Make the economic action and authority requested understandable before a wallet opens. A frontier is a comparison of exact alternatives, not a collection of generic permission switches. Use a restrained light interface, readable numbers and explicit status text. No invented cost savings, optimality badge or unverified security certification.

## Screens and interactions

| Screen | Required content | Acceptance |
| --- | --- | --- |
| Intent setup | Account, supplier ENS/address, input token, hard cap, per-asset invoice floors, permitted pools/fees, deadline, network | Review exact canonical bounds before registerIntent wallet call |
| Discovery | Actual names/records, quote progress, successful/failed routes, snapshot/block and candidate cap | No invented cards when fewer than two live routes exist |
| Frontier comparison | Cost in common input asset, minimum output, fee/pool, gas estimate, required signers, minimal/Pareto labels | Table sort cannot change signed plan; labels include bounded-space note |
| Exact plan detail | Full amounts/base units, recipient, account, hashes, policy epochs, quote block/expiry and own requested delta | Copy/export full typed object; users can verify digest |
| Consent collection | Separate domain cards keyed by planHash+policyId; pending/declined/signed/stale/consumed | Signing A never lights up B; no global authority toggles |
| Execution | Preflight, account governance hold, submit, included, confirmations, explorer links | Disabled action lists precise reason; no premature success |
| Audit/recovery | Intent lock, consumed deltas, failed attempts, tx and source evidence | Reload reconstructs same authoritative result |

## Review copy

Use: "Treasury: allow 105 TEST-IN for this plan. Base limit: 100. Hard ceiling: 110. Expires at [exact time]." Use: "Supplier: accept TEST-ALT for this plan only." Avoid "Enable treasury" and "Approve all future actions." Never request a blind signature. Show full address alongside ENS name and display chain before the sign button.

The main action is "Sign this plan's treasury exception" (or relevant domain). Settlement action is "Submit governed settlement". Pending text must distinguish account review from network mining. Stale copy: "A policy changed. Refresh the alternatives and collect new signatures." Decline copy: "No permission granted. You can review another plan."

## Numerical and status rules

Display token symbol plus checksummed address tooltip; token symbols alone can collide. Format decimals from verified decimals() metadata; preserve exact base units in expandable review. Never use floating-point arithmetic for signature values. Gas is estimated separately from amountIn; compare in token base units only when tokenIn matches. Use UTC plus local timezone display for deadlines and warn when <60 seconds remain.

Mode banner persists across every screen: Fixture, Local fork, or Live Sepolia. Fixture signatures/transactions cannot be shown in the live receipt list. Highlight quote refresh as a new plan with previous signatures retained only in history. Superseding in UI does not cryptographically revoke signatures; explain cancel/burn when needed.

## Layout and accessibility

Desktop comparison table becomes stacked cards below 768px; entire journey usable at 375px. Use 16px body text, semantic headings/buttons, labeled controls, visible keyboard focus, sufficient text contrast and no color-only states. Put destructive cancel/revoke behind explicit intent/nonce review, without obscuring normal approvals. Screen-reader live region announces quote completion, stale status and transaction inclusion. Test at 200% zoom.

## Required empty/error cases

Unregistered name, wrong chain, unsupported wallet signer, no liquidity, all candidates hard-rejected, all policies already satisfied, oversized search, incomplete search, expired quote, signer declined, stale policy, RPC unavailable, governance delay, transaction reverted, account-layer rejection, reorg, prior intent settled and replaced transaction. Each state has one concrete next action; no auto-expanding budget or automatic fixture fallback.

## User review test

T-18: three role operators can independently identify what changes, amount/asset/recipient, expiry and what remains bounded before signing. Record observed failures; three successful task completions are a demo usability target, not customer validation. If one builder plays all roles, disclose that instead of reporting independent participants.
