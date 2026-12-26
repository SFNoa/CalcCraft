-- CalcCraft Cross-Device Cloud Sync Vaults (Cloudflare D1 / SQLite)
-- Raw sync keys are NEVER stored; only SHA-256 hashes (key_hash) are persisted.

CREATE TABLE IF NOT EXISTS sync_vaults (
  key_hash TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sync_vaults_updated_at
  ON sync_vaults(updated_at);
