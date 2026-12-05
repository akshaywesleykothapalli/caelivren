# P1 — governed account creation preflight (2026-12-05, ~14:45 IST)

No wallet request, signature or public transaction was sent. The fork run used local impersonation only; it is not public evidence.

## Provenance (C1)

- Upstream official catalog fetched 2026-12-05: https://raw.githubusercontent.com/PracticalParticle/Bloxchain-Protocol/main/official-deployed-addresses.json (catalog `createx-v1.1.0`, updated 2026-12-02; Sepolia `status: official`, mirroredAt 2026-12-01). Linked from the repository README "Official CreateX catalog" section.
- Matches the installed `@bloxchain/contracts` 2.0.0 catalog (npm integrity pinned in package-lock.json): BasicFactory `0xd0B7fb73518a6F02A06213c909EcB9F410C48Da8`, BasicAccount template `0xcD82b509a099B69e612eBC8c20bBe9f900b17402`, Sepolia gas overlay `sendWithGasLimit` 100,000,000.
- Live reads (`npm run preflight`, block 12275026): factory code hash `0x3823…1a8c`, template code hash `0xbc19…dfd`, linked runtime equals installed artifact (CBOR excluded), factory implementation pin equals template.

## Simulation (`scripts/diagnose-creation.ts` → `evidence/creation-diagnosis.json`)

Local anvil fork of Ethereum Sepolia at block 12275039, chain id 11155111, real role addresses:

| Check | Result |
| --- | --- |
| eth_call at 16,777,216 / 50M / 100M gas | OK; returns `0xe1c27c41C521d28ba6bD2EB10Fa6e7f9592845AF` |
| estimateGas | 16,665,542 |
| Impersonated send, gas 100M, public fee estimate | success; gasUsed 16,152,497; cost 8,752,020,516,989 wei (~0.0000088 ETH) |
| Fork account reads | owner `0x6A1e…493f`, broadcasters `[0x6E99…2dE6]`, recovery `0x1Aa3…8752`, timelock 86400 s |

Conclusion: the creation call itself succeeds with these roles. The P0 revert came from the public RPC (publicnode) `eth_call`/`estimateGas`, not the contract. Exact RPC cause is unconfirmed. The public account address may differ from the fork result.

## Exact wallet request prepared by the app (`POST /api/account-request`)

- from: `0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f` (Caelivren Test, owner)
- to: `0xd0B7fb73518a6F02A06213c909EcB9F410C48Da8` (official BasicFactory), chainId 11155111, value 0
- gas limit: 100,000,000 (official Sepolia overlay)
- data: `cloneBlox(owner, broadcaster 0x6E99Df9334aeA3988403Ee53abB2327741652dE6, recovery 0x1Aa33f84062d115c710bF9423fe82EbC43328752, 86400)` = `0x361d9982…00015180`; byte-identical to the fork-simulated calldata.
- Client re-checks connected account, chain 0xaa36a7, protected-wallet block, exact calldata/gas/value before `eth_sendTransaction` (`src/wallet/testnet.ts`).

## Cost

Public estimate maxFeePerGas 650,204 wei, priority 2 wei → reserve at 100M gas ≈ 0.000065 ETH; expected actual ≈ 0.0000088 ETH. Owner holds 0.05 ETH. Risk: if the wallet chooses a much higher fee (e.g. ≥ 0.5 gwei max fee), the 100M reservation exceeds 0.05 ETH and the wallet will show insufficient funds. Do not fund; lower the fee in the wallet's advanced settings instead.

## Expected postconditions after approval

Receipt status success, `to` = factory, clone address decoded from receipt (`/api/account-receipt`), account code present, owner/broadcaster/recovery/timelock reads equal the values above, owner nonce 1, no other balances changed.

## Not proven by creation

Settlement permission configuration, bootstrap revocation, authorized-vs-unauthorized operations and consent-delta enforcement on the public account remain open (P1 step 6). Account creation does not pass the Bloxchain sponsor gate.

## Outcome — public creation (user-signed, 2026-12-05)

Verified by `scripts/verify-account-creation.ts` → `evidence/account-creation.json` (status PASS).

- Tx `0x471e94d908437b2dbe7e7a743ca5e58facb3c4f68a02d08e5b177a889d0f8ac6`, Sepolia block 12275093, status success, gasUsed 76,960,858 (limit 78,203,464 set by the wallet), fee 0.000110633 test ETH. https://sepolia.etherscan.io/tx/0x471e94d908437b2dbe7e7a743ca5e58facb3c4f68a02d08e5b177a889d0f8ac6
- Governed account (BasicAccount clone): `0xd23036Ce512D177D03268aea8d35e1202B98494b`. Code is an EIP-1167 minimal proxy to the official template `0xcD82b509a099B69e612eBC8c20bBe9f900b17402`. Factory event topics: implementation, clone, owner.
- Role reads: owner `0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f`, broadcasters `[0x6E99Df9334aeA3988403Ee53abB2327741652dE6]`, recovery `0x1Aa33f84062d115c710bF9423fe82EbC43328752`, timelock 86400 s. SDK `assertOwnedAccount` passes.

### Wallet changed the transaction shape

MetaMask did not send the prepared direct call. It sent an EIP-7702 (type 4) transaction to `0xdb9b1e94b5b69df7e401ddbede43491141047db3` (selector `0xcef6d209`) with an authorization delegating the owner EOA to `0x63c0c19a282a1b52b07dd5a65b58948a07dae32b`. The input embeds the exact prepared `cloneBlox` call to the official factory, value 0. The owner EOA now has code `0xef0100 63c0c19a…e32b` and nonce 2. These addresses are believed to be MetaMask Delegation Framework contracts (smart account upgrade); this is not independently verified here.

Impact: Bloxchain `EngineBlox` and `ConsentExecutor` both verify signatures by raw `ecrecover`, so the owner key still signs for the owner address. The app's receipt route required `receipt.to == factory` and would have reported this valid creation as unrecognized; fixed to require an official-factory log instead (`app/api/account-receipt/route.ts`). The user may revert the delegation from MetaMask's account settings; that is a separate wallet transaction.

### Corrections to the preflight above

- The calldata was not sent byte-identically: the wallet wrapped it (above).
- The local fork's 16,152,497 gas did not reproduce public Sepolia gas usage (76,960,858 actual, consistent with the catalog's ~76.7M observation). Fork gas figures are not predictive for this network.
