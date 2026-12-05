# Machine-readable specification artifacts

- eip712-types.json: exact struct fields/type order and domain template. The template is intentionally not signable until a real executor is deployed. Build a separate reachable-types map for each signing primary type.
- plan.schema.json: JSON Schema 2020-12 envelope shape, decimal-string integers and hex fields. Shape validation does not verify uint widths, live addresses, hashes or authorization.
- openapi.json: proposed OpenAPI 3.1 routes, session auth and data schemas. No server exists yet.
- schema.sql: initial SQLite DDL; documentation checks execute it in memory. Database records never grant settlement authority.
- solver-fixtures.json: synthetic expected minimal/Pareto outputs, not actual quotes or cryptographic vectors.

Normative semantics are in docs/03-Protocol-Specification.md and docs/09-Smart-Contract-Specification.md. Generate and independently verify actual TypeScript/Solidity hash/signature vectors during M1. No cryptographic vectors or contract tests have been passed by this package.
