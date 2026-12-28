-- Private, resumable checks. Only a completed review is promoted to the
-- ordinary version histories. Cancelling never leaves a partial publication.
CREATE TABLE theory_splits (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL,
  basis TEXT NOT NULL,
  recipe TEXT NOT NULL,
  expires INTEGER NOT NULL,
  receipt TEXT
);
CREATE UNIQUE INDEX split_in_progress ON theory_splits(owner,source_id) WHERE receipt IS NULL;
CREATE INDEX split_expiry ON theory_splits(expires);
CREATE TABLE split_editions (
  job TEXT NOT NULL REFERENCES theory_splits(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  draft_id TEXT NOT NULL,
  edition INTEGER NOT NULL,
  new_series INTEGER NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  raw TEXT NOT NULL,
  ancestors TEXT NOT NULL,
  parents TEXT NOT NULL,
  manuscript_hash TEXT NOT NULL,
  proof_stats TEXT,
  ada_source_hash TEXT,
  structure_lines TEXT,
  checker_version TEXT,
  payload_hash TEXT,
  deductions INTEGER,
  parts INTEGER,
  UNIQUE(job,position)
);
CREATE TABLE split_python_parts (
  edition_id TEXT NOT NULL REFERENCES split_editions(id) ON DELETE CASCADE,
  part INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY(edition_id,part)
) WITHOUT ROWID;

-- Big manuscripts use the same immutable blocks as normal workspace saves.
-- On success ownership of these blocks transfers to the newly created rows.
CREATE TRIGGER discard_split_source AFTER DELETE ON split_editions
WHEN OLD.raw GLOB '@ada-source:*'
BEGIN
  DELETE FROM workspace_source_parts WHERE source=OLD.raw
    AND NOT EXISTS (SELECT 1 FROM publications WHERE id=OLD.id AND raw=OLD.raw);
END;
