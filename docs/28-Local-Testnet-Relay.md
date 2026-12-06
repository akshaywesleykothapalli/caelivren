# Dedicated local Sepolia broadcaster
The optional relay removes routine broadcaster wallet switching, not owner authorization or independent consent. It can only relay a fresh canonically encoded owner-signed governed request after the user clicks **Approve & relay**. It does not batch arbitrary transactions or hold owner, supplier, treasury, security or recovery keys.
- Default disabled. Hosted origins are refused. The private key is never committed, returned by an API, stored in a browser, or printed. Use a separate test-only Keychain item; never export an existing wallet or use real assets.
- Relay applies only to one configured, verified enrolled treasury. It must equal the currently enrolled single broadcaster. Current owner SIWE session plus origin and CSRF validation required. Accepts only registerIntent, exact executor WETH approval under an active hard cap, prepared settle and prepared cancelIntent. No guard, role, policy, recovery or ownership mutations.
- Fresh independent inner estimate/simulation and exact signed outer call simulation occur before broadcast. Zero value; direct target is the governed account. Gas fee is capped at 0.001 test ETH per attempt and 0.003 test ETH total reserved in 24 hours. Local disposable Anvil pricing has a larger test-only budget and requires a loopback RPC that responds to anvil_nodeInfo.
- Durable relay_attempts table reserves fee budget before send; repeated signed payload refused. Uncertain submissions block other sends. Inspect canonical receipt and nonce; never clear an unknown attempt blindly. A mined outer receipt alone never implies inner success.
- Owner and independently required policy signers still approve. Recurrence creates due review items and invoices only; no cron signer or unattended payment.
## Operator commands
From repo root, on macOS:
`node scripts/local-relay.mjs provision <verified test treasury>`
`node scripts/local-relay.mjs start <verified test treasury> 3014`
The launcher prints the public dedicated address only. The Mac Keychain stores the private key; the local server receives it in runtime memory/environment. Stop the server to stop execution. A production deployment should replace this local development signer with a managed signing service and separately reviewed security controls, not export a key to hosted env.
## One-time replacement
Launch the relay, sign into the selected treasury as its owner, inspect pending update. Explicitly review the exact on-chain broadcaster replacement request. Owner signs pending exact update, previous broadcaster submits a freshly simulated approval. Independently verify exact remaining grants and original account unchanged. Fund dedicated relay with test ETH only (optional UI target 0.003 test ETH), then turn on relay for each reviewed payment. Never transfer mainnet assets.
## Evidence
See evidence/RELAY-FORK.json and evidence/RELAY-ROTATION-FORK.json (disposable local fork, genuine contract calls, no public relay payment). Public second treasury fully onboarded before replacement; evidence/RELAY-ACTIVATION-PREFLIGHT.json is read-only proposed replacement; user review pending.
