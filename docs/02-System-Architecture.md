# System architecture

Cælivren has two execution surfaces: a local wallet-enabled Next.js workspace and a public read-only Cloudflare Pages demo.

| Layer | Implementation |
| --- | --- |
| UI and local API | `app/`, `src/components/`, `src/client/` |
| Planning and hashes | `src/protocol/`, `src/swap/` |
| Identity | `src/ens/`; pinned ENS resolution and HTTPS manifest validation |
| Governance | `src/setup/`, `src/wallet/`; official Bloxchain SDK and exact wallet review |
| Persistence and reconciliation | `src/server/`, `spec/schema.sql`; SQLite durable local projections |
| Contracts | `contracts/src/PolicyRegistry.sol`, `contracts/src/ConsentExecutor.sol` |
| Public planning | `src/public-demo/`; read-only ENS, quotes, Worker AI and MCP |

```mermaid
flowchart LR
  I[Payment intent] --> D[ENS discovery]
  D --> Q[Uniswap quotes]
  Q --> S[Deterministic solver]
  S --> W[Plan review and wallet consent]
  W --> B[Bloxchain governed account]
  B --> E[ConsentExecutor]
  E --> R[Current PolicyRegistry]
  E --> U[Uniswap router]
  U --> P[Supplier]
  E --> V[Receipt reconciliation]
```

The model is advisory: authoritative permissions and economics come from deterministic checks and on-chain state. Independently required authorities sign exact EIP-712 deltas for a frozen plan. The executor verifies bounds, policy epochs, replay keys, recipient and output. An outer successful receipt does not prove inner execution, and a local fork result is not public chain evidence.

The local API binds wallet sessions to an exact origin, protects mutations with CSRF checks, and persists business and intent projections. The public demo holds no signer and exposes no execution path. The optional local testnet relay has a separate, bounded signer and requires a fresh reviewed owner-signed request; see [relay operation](28-Local-Testnet-Relay.md).

See [protocol specification](03-Protocol-Specification.md), [contract specification](09-Smart-Contract-Specification.md), [security threat model](10-Security-Threat-Model.md) and the [root README](../README.md).
