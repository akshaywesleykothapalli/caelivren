PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE intents (
  chain_id TEXT NOT NULL,
  executor TEXT NOT NULL,
  intent_id TEXT NOT NULL,
  account TEXT NOT NULL,
  hard_constraints_hash TEXT NOT NULL,
  hard_constraints_json TEXT NOT NULL CHECK(json_valid(hard_constraints_json)),
  status TEXT NOT NULL CHECK(status IN ('DRAFT','ACTIVE','SETTLED','CANCELLED','EXPIRED')),
  registration_tx TEXT,
  settlement_tx TEXT,
  as_of_block TEXT,
  as_of_block_hash TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY(chain_id, executor, intent_id)
);
CREATE TABLE policy_snapshots (
  snapshot_id TEXT PRIMARY KEY,
  chain_id TEXT NOT NULL,
  registry TEXT NOT NULL,
  policy_root TEXT NOT NULL,
  source_block TEXT NOT NULL,
  source_block_hash TEXT NOT NULL,
  policies_json TEXT NOT NULL CHECK(json_valid(policies_json)),
  created_at TEXT NOT NULL
);
CREATE TABLE discovery_snapshots (
  snapshot_id TEXT PRIMARY KEY,
  mode TEXT NOT NULL CHECK(mode IN ('fixture','fork','live')),
  chain_id TEXT NOT NULL,
  source_block TEXT NOT NULL,
  source_block_hash TEXT NOT NULL,
  manifest_json TEXT NOT NULL CHECK(json_valid(manifest_json)),
  ens_evidence_json TEXT NOT NULL CHECK(json_valid(ens_evidence_json)),
  failures_json TEXT NOT NULL CHECK(json_valid(failures_json)),
  complete INTEGER NOT NULL CHECK(complete IN (0,1)),
  solver_version TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE plans (
  plan_hash TEXT PRIMARY KEY,
  chain_id TEXT NOT NULL,
  executor TEXT NOT NULL,
  intent_id TEXT NOT NULL,
  policy_snapshot_id TEXT NOT NULL REFERENCES policy_snapshots(snapshot_id),
  discovery_snapshot_id TEXT NOT NULL REFERENCES discovery_snapshots(snapshot_id),
  envelope_json TEXT NOT NULL CHECK(json_valid(envelope_json)),
  diagnosis_json TEXT NOT NULL CHECK(json_valid(diagnosis_json)),
  status TEXT NOT NULL CHECK(status IN ('DISCOVERED','DIAGNOSED','AWAITING_CONSENT','READY','GOVERNANCE_PENDING','SUBMITTED','INCLUDED','CONFIRMED','HARD_REJECTED','STALE','EXPIRED','FAILED','ORPHANED')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(chain_id,executor,intent_id) REFERENCES intents(chain_id,executor,intent_id)
);
CREATE INDEX plans_by_intent ON plans(chain_id,executor,intent_id);
CREATE TABLE consents (
  delta_digest TEXT PRIMARY KEY,
  chain_id TEXT NOT NULL,
  executor TEXT NOT NULL,
  plan_hash TEXT NOT NULL REFERENCES plans(plan_hash),
  policy_id TEXT NOT NULL,
  authority TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  nonce TEXT NOT NULL,
  delta_json TEXT NOT NULL CHECK(json_valid(delta_json)),
  signature TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('STORED','STALE','BURNED','CONSUMED')),
  created_at TEXT NOT NULL,
  UNIQUE(chain_id,executor,policy_id,authority,nonce)
);
CREATE TABLE operations (
  operation_id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  route TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_digest TEXT NOT NULL,
  plan_hash TEXT REFERENCES plans(plan_hash),
  governed_operation_id TEXT,
  tx_hash TEXT,
  status TEXT NOT NULL CHECK(status IN ('PREPARED','GOVERNANCE_PENDING','SUBMITTED','INCLUDED','CONFIRMED','FAILED','ORPHANED')),
  response_json TEXT NOT NULL CHECK(json_valid(response_json)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  UNIQUE(session_id,route,idempotency_key)
);
CREATE TABLE chain_events (
  chain_id TEXT NOT NULL,
  tx_hash TEXT NOT NULL,
  log_index INTEGER NOT NULL CHECK(log_index >= 0),
  block_number TEXT NOT NULL,
  block_hash TEXT NOT NULL,
  contract_address TEXT NOT NULL,
  canonical INTEGER NOT NULL CHECK(canonical IN (0,1)),
  event_name TEXT NOT NULL,
  decoded_json TEXT NOT NULL CHECK(json_valid(decoded_json)),
  PRIMARY KEY(chain_id,tx_hash,log_index)
);
CREATE INDEX events_by_block ON chain_events(chain_id,block_hash);
CREATE TABLE audit_entries (
  entry_id TEXT PRIMARY KEY,
  request_id TEXT,
  intent_id TEXT,
  plan_hash TEXT,
  category TEXT NOT NULL,
  sanitized_json TEXT NOT NULL CHECK(json_valid(sanitized_json)),
  created_at TEXT NOT NULL
);
CREATE TABLE auth_challenges (
  challenge_id TEXT PRIMARY KEY,
  address TEXT NOT NULL,
  chain_id TEXT NOT NULL,
  audience TEXT NOT NULL,
  nonce_hash TEXT NOT NULL UNIQUE,
  message TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT
);
CREATE TABLE sessions (
  session_id_hash TEXT PRIMARY KEY,
  address TEXT NOT NULL,
  chain_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  audience TEXT NOT NULL DEFAULT ''
);

-- F5: durable indexing checkpoints and receipt evidence. Heights remain decimal TEXT.
CREATE TABLE chain_sync (
  chain_id TEXT NOT NULL,
  executor TEXT NOT NULL,
  indexed_through TEXT NOT NULL,
  block_hash TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY(chain_id,executor)
);
CREATE TABLE chain_checkpoints (
  chain_id TEXT NOT NULL,
  executor TEXT NOT NULL,
  block_number TEXT NOT NULL,
  block_hash TEXT NOT NULL,
  parent_hash TEXT NOT NULL,
  PRIMARY KEY(chain_id,executor,block_number)
);
CREATE TABLE operation_receipts (
  operation_id TEXT PRIMARY KEY REFERENCES operations(operation_id),
  block_number TEXT,
  block_hash TEXT,
  detail_json TEXT NOT NULL CHECK(json_valid(detail_json))
);

CREATE INDEX events_by_executor_tx ON chain_events(chain_id,contract_address,tx_hash,canonical);
CREATE INDEX events_by_plan ON chain_events(chain_id,contract_address,event_name,canonical,lower(json_extract(decoded_json,'$.planHash')));
CREATE INDEX events_by_intent ON chain_events(chain_id,contract_address,event_name,canonical,lower(json_extract(decoded_json,'$.intentId')));
CREATE INDEX operations_by_status ON operations(status,route,updated_at);

CREATE TABLE rate_limits (
 bucket_key TEXT NOT NULL,
 bucket_start INTEGER NOT NULL,
 count INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 PRIMARY KEY(bucket_key,bucket_start)
);
CREATE TABLE request_keys (
 session_id TEXT NOT NULL,
 route TEXT NOT NULL,
 idempotency_key TEXT NOT NULL,
 request_digest TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('IN_PROGRESS','DONE','RETRYABLE')),
 owner TEXT NOT NULL,
 lease_until TEXT NOT NULL,
 status_code INTEGER,
 response_json TEXT CHECK(response_json IS NULL OR json_valid(response_json)),
 expires_at TEXT NOT NULL,
 PRIMARY KEY(session_id,route,idempotency_key)
);

-- Local business workspaces are metadata, not on-chain authorities.
CREATE TABLE business_workspaces (
 id TEXT PRIMARY KEY,
 account TEXT NOT NULL,
 owner TEXT NOT NULL,
 name TEXT NOT NULL,
 created_at TEXT NOT NULL,
 UNIQUE(account,name)
);
CREATE INDEX business_workspace_account ON business_workspaces(account);
CREATE TABLE business_invoices (
 id TEXT PRIMARY KEY,
 workspace_id TEXT NOT NULL REFERENCES business_workspaces(id),
 supplier_name TEXT NOT NULL,
 supplier_address TEXT NOT NULL,
 manifest_digest TEXT NOT NULL,
 reference TEXT NOT NULL,
 amount_usdc TEXT NOT NULL,
 created_at TEXT NOT NULL,
 UNIQUE(workspace_id,reference)
);
CREATE TABLE business_schedules (
 id TEXT PRIMARY KEY,
 workspace_id TEXT NOT NULL REFERENCES business_workspaces(id),
 invoice_id TEXT NOT NULL REFERENCES business_invoices(id),
 next_due TEXT NOT NULL,
 interval_days INTEGER NOT NULL CHECK(interval_days BETWEEN 1 AND 365),
 status TEXT NOT NULL CHECK(status IN ('ACTIVE','PAUSED')),
 created_at TEXT NOT NULL,
 UNIQUE(workspace_id,invoice_id)
);
CREATE TABLE business_invoice_payments (
 invoice_id TEXT PRIMARY KEY REFERENCES business_invoices(id),
 tx_hash TEXT NOT NULL UNIQUE,
 intent_id TEXT NOT NULL,
 received_usdc TEXT NOT NULL,
 verified_block TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE TABLE business_schedule_occurrences (
 id TEXT PRIMARY KEY,
 schedule_id TEXT NOT NULL REFERENCES business_schedules(id),
 due_at TEXT NOT NULL,
 created_at TEXT NOT NULL,
 UNIQUE(schedule_id,due_at)
);
CREATE TABLE business_invoice_intents (
 invoice_id TEXT PRIMARY KEY REFERENCES business_invoices(id),
 intent_id TEXT NOT NULL UNIQUE,
 created_at TEXT NOT NULL
);
CREATE TABLE business_invoice_cancelled_intents (
 intent_id TEXT PRIMARY KEY,
 invoice_id TEXT NOT NULL REFERENCES business_invoices(id),
 finalized_block TEXT NOT NULL,
 created_at TEXT NOT NULL
);
-- Explicit, owner-authorized testnet relay attempts. Repeated signed calldata is never resubmitted.
CREATE TABLE relay_attempts (
 request_hash TEXT PRIMARY KEY,
 governed_account TEXT NOT NULL,
 actor TEXT NOT NULL,
 signer TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('RESERVED','SUBMITTED','CONFIRMED','FAILED','UNKNOWN')),
 max_fee_wei TEXT NOT NULL,
 tx_hash TEXT UNIQUE,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX relay_attempts_signer_date ON relay_attempts(signer,created_at);
