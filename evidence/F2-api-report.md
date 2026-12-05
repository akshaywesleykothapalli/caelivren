# F2 — Manifest-driven ENS discovery

Date: 5 December 2026. Scope: FR-01 (the endpoint change affects discovery; fail closed), FR-02 (the manifest shapes the candidates) and the docs/08 provider-URL safety rules (T-19). No public transaction was sent.

## What changed

- **`src/ens/manifest.ts`** (new). `fetchManifest(url, …)` never throws; every failure is a status. Rules:
  - https only. http is allowed only to a loopback host, and only in local mode (`CAELIVREN_LOCAL_ENDPOINTS`; off by default in production).
  - No credentials in the URL.
  - Every DNS answer must be public. Private, CGNAT, link-local, documentation, multicast, reserved and IPv4-mapped forms are blocked.
  - The socket connects to the address that was checked (pinned lookup), so DNS rebinding cannot redirect it.
  - Redirects are refused. Total timeout 5 s, at most 64 KiB, JSON content type only.
  - Strict schema `caelivren.supplier-manifest.v1`; unknown fields are rejected. Name, supplier and chain must match the ENS resolution.
  - The body digest (keccak256) is recorded.
  - `universeFor(hard, manifest)` = intent hard bounds ∩ manifest acceptance. It can only narrow, never widen.
- **`src/server/plans.ts` `discover`:**
  - The endpoint record is now required.
  - The manifest is fetched, and the candidate outputs and fees come from `universeFor`.
  - A refused manifest, or an empty intersection, gives `HARD_CONSTRAINT` (retryable on timeout or network failure).
  - The manifest URL, digest, universe and exclusions are stored in `discovery_snapshots.manifest_json`, the audit entry and the response.
- **`/api/supplier/manifest`:** adds `acceptedFeeTiers: [500, 3000]`.

## Evidence

| Check | Result |
|---|---|
| Unit tests (`tests/manifest.test.ts`, 32) | **IP classification:** v4, v6, mapped. **URL rules:** local mode, credentials, scheme. **Blocks:** private DNS answers before connecting, including a mixed public plus metadata-IP answer. **Pinning:** one DNS lookup, then connect to the checked address. **Fetch failures:** redirect, oversize, timeout, non-JSON, non-200, unknown field, bad fee tier, wrong chain, wrong supplier or name, connection refused. **Universe:** endpoint A vs B gives a different universe; it never widens; exclusions are reported. |
| Fork end-to-end (`npx tsx scripts/rehearse-api.ts` → `evidence/F2-api-rehearsal.json`) | PASS, 16 steps. On a Sepolia fork, the name owner (impersonated) set `com.caelivren.endpoint` with the resolver's `setText`. **Endpoint A** (fee 3000 only) → plans only at fee 3000. **Manifest for another supplier** → HARD_CONSTRAINT. **Record removed** → HARD_CONSTRAINT. **Endpoint B** (500 + 3000) → plans at both fees, with a different digest and no code edit. The F1 flow then passed unchanged (consent, preflight, settle, CONFIRMED). This is **not public evidence**: the record change happened only on the fork. |
| Live read (`npx tsx scripts/check-manifest.ts` → `evidence/F2-live-manifest.json`) | PASS. At Sepolia block 12276702, `caelivren-supplier.eth` resolves to `0x5988…25B2` with endpoint `http://127.0.0.1:3010/api/supplier/manifest`. The manifest was fetched in local mode, digest `0xe4b87424…95f4`. Universe for the P3 intent: USDC at fees 500 and 3000; nothing excluded. |
| Other checks | vitest 74/74; typecheck ok; Foundry 34/34; parity 16; API smoke 12; build ok with 0 warnings. |

## Limits

- The live endpoint is loopback, so a production deployment refuses it until the record points to a public https host. Changing the live record is a Sepolia write by the name owner. It is not done, and needs approval.
- The `GovernedSwap` panel still resolves ENS in the browser without the manifest. It moves to `/api/v1` in F3.
