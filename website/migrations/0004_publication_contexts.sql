-- Only the independent edition checker writes these rows. Keep the compressed
-- context outside the publication record and each SQL insert under D1's limit.
CREATE TABLE IF NOT EXISTS publication_contexts (
  publication_id TEXT NOT NULL REFERENCES publications(id) ON DELETE CASCADE,
  checker_version TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  ancestors TEXT NOT NULL,
  plan_hash TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  part INTEGER NOT NULL CHECK (part >= 0 AND part < parts),
  parts INTEGER NOT NULL CHECK (parts BETWEEN 1 AND 128),
  gzip TEXT NOT NULL CHECK (length(gzip) BETWEEN 1 AND 80000),
  PRIMARY KEY (publication_id, part)
);
