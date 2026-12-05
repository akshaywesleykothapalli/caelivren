# Hackathon implementation amendment

This decision record supersedes the relevant V1 planning passages for code built from 5 December 2026 onward. The archived consolidated documents remain the original specification edition.

- All implementation, dependencies, test output and generated evidence are stored under Desktop/Caelivren.
- Keep immutable registered intents and one settlement per intent. Keep all canonical CF-1 signing fields and type strings.
- Quote evidence remains committed and exact swap amounts/minimums/deadlines are enforced. Remove the on-chain blockhash/256-block age requirement. Historical quote metadata is advisory, never proof of a fair price.
- Pareto vector is required-authority count and input amount in the same input token. Gas is informational, not a ranking dimension. This changes fixture Pareto expectations from the earlier three-dimensional specification.
- Retain output floors, permitted output assets, pool/fee bounds, policy epochs, nonce use and atomic balance checks.
- Optional LLM remains deferred. Local test accounts and routers must always be labeled local/fixture; no sponsor gate passes from a mock.
- Bloxchain direct approvals and separately permissioned meta approvals have different timing semantics; inspect and test the exact supported path. No experimental-account substitution without disclosure.

## Brand rename

On 5 December 2026 the user selected Caelivren as the new public name. Active branding, package/directory names and experimental ENS record keys use Caelivren. CF-1 deliberately retains its legacy EIP-712 domain name `ConsentFrontier`, version `1`; all signed type strings remain unchanged. Historical binary exports and evidence retain their original content and are explicitly archived.
