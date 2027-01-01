ALTER TABLE attachment_chunks ADD COLUMN deleted_at INTEGER;
CREATE INDEX IF NOT EXISTS idx_chunks_eliminati ON attachment_chunks(deleted_at) WHERE deleted_at IS NOT NULL;
