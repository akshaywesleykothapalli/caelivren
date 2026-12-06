# Data schema and persistence

Executable SQLite DDL is in spec/schema.sql. It is implemented locally with built-in node:sqlite; the database remains a cache and audit store, never settlement authority.

## Representation

Use lowercase 0x-prefixed address/bytes32 text on the wire and in storage; checksum only for display. Parse to ABI types before hashing. uint256 values are decimal strings in JSON and TEXT in SQLite; JavaScript Number and SQLite INTEGER cannot safely store them. uint64 times/versions are also decimal strings on the API. For SQL timestamps use ISO 8601 UTC text and distinguish client time from block timestamp.

Store typed plan JSON with schemaVersion="CF-1", the digest and complete source snapshot. Hashes are derived from ABI/EIP-712 data, never from database JSON serialization. spec/plan.schema.json validates shape; runtime validation must additionally enforce checksums/byte widths, bounds, hashes, duplicate prevention and chain state.

## Entities

| Table | Key | Contents / rule |
| --- | --- | --- |
| intents | chain_id, executor, intent_id | Immutable bounds and authoritative on-chain projection |
| policy_snapshots | snapshot_id | Domain-ordered policy refs, source block/hash and normalized contents |
| discovery_snapshots | snapshot_id | ENS record evidence, candidates, skipped routes, generation limits |
| plans | plan_hash | Intent FK, policy/discovery refs, canonical typed object and diagnostics |
| consents | delta_digest | Plan FK, domain policy/version, authority, nonce, typed delta and signature |
| operations | operation_id | Idempotency key, request digest, Bloxchain operation and chain tx |
| chain_events | chain_id, tx_hash, log_index | Block identity, canonical/reorg status, decoded event |
| audit_entries | entry_id | Sanitized traces with intent/plan/request correlation |

Nonces are globally unique per policy/authority ON-CHAIN. Database uniqueness includes chain/executor domain and is a cache defense and must not be treated as final settlement authority. A conflicting nonce for another plan returns NONCE_CONFLICT; do not overwrite a stored consent. On chain consumption prevents two independent servers from racing past this cache.

## Transactions and retention

Use SQLite foreign_keys=ON, WAL for local persistent deployments and short write transactions. Atomically store an acknowledged consent and append audit entry before response. Reconcile receipts with chain_events and update projections in one database transaction. Every event has blockHash; on parent-hash mismatch mark affected events noncanonical and replay from last agreed block. A unique intent settlement in SQL is not a substitute for the executor's lock.

Retain sanitized demo evidence and signed artifacts until judging finishes; expose consents only to the intent participants unless knowingly published on-chain. Default off-chain retention target 30 days, configurable by operator. On-chain signatures and events cannot be deleted. Back up SQLite before migrations; run restore-and-reconcile test. Hosting must use persistent disk or a managed persistent SQLite-compatible service; ephemeral serverless filesystem is unsuitable.

## Validation layering

Request schema -> semantic validator -> EIP-712 recomputation -> current chain preflight -> contract execution. Each layer can reject independently. Malformed JSON cannot reach wallets; a valid JSON object is not necessarily an authorized plan.

## F5 recovery implementation

`chain_sync` stores a per-chain/executor durable cursor. `chain_checkpoints` retains verified event-block and batch-boundary identities, including empty ranges. `operation_receipts` persists block identity and sanitized operation evidence. Scans are limited to 256 blocks per batch and eight batches per API pass; the independent read-only worker continues catch-up. A batch advances its cursor and applies projections atomically, with a cursor comparison for concurrent workers.

The default target is the RPC finalized block; an explicit depth override is named in evidence. Receipt inclusion is separate from confirmation. On a changed canonical checkpoint, events beyond the last agreed checkpoint become noncanonical; affected plans become ORPHANED and consents require fresh review. Replay updates intent state and recovers matching operations, including PREPARED operations with no recorded hash. Nothing is resubmitted.

Migration from CF-1-db-1 to CF-1-db-2 uses a consistent VACUUM INTO backup, additive tables/indexes and a transaction. Unknown versions fail closed. Close/reopen, backup/restore, missing browser acknowledgement, re-inclusion and empty-branch reorg tests are in tests/reconcile.test.ts; a real disposable-fork proof is in evidence/F5-recovery-rehearsal.json.
