-- ACMS AMI-CHAT-VAULT-001 metadata index only.
-- NO clinical conversation content may be stored in this schema/table.
-- Apply only after Founder review and use a dedicated least-privilege Neon connection.
-- The index is intentionally outside the public schema so it is not part of the app Data API surface.
CREATE SCHEMA IF NOT EXISTS acms_internal;

CREATE TABLE IF NOT EXISTS acms_internal.ami_chat_index (
  user_id uuid PRIMARY KEY,
  message_count integer NOT NULL DEFAULT 0 CHECK (message_count >= 0),
  first_message_at timestamptz,
  last_message_at timestamptz,
  retention_started_at timestamptz,
  next_retention_at timestamptz,
  last_retention_at timestamptz,
  last_retention_deleted integer NOT NULL DEFAULT 0 CHECK (last_retention_deleted >= 0),
  subscription_valid_until timestamptz,
  purge_due_at timestamptz,
  last_purge_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ami_chat_index_purge_due_idx ON acms_internal.ami_chat_index (purge_due_at) WHERE purge_due_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS ami_chat_index_next_retention_idx ON acms_internal.ami_chat_index (next_retention_at) WHERE next_retention_at IS NOT NULL;
COMMENT ON TABLE acms_internal.ami_chat_index IS 'Metadata-only index for encrypted Dokter Ami conversation vault. Clinical message content remains encrypted in private R2.';
