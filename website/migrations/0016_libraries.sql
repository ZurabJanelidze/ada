-- Libraries are curated by an account, independently of publication authorship.
CREATE TABLE libraries (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  is_public INTEGER NOT NULL CHECK (is_public IN (0, 1)),
  revision INTEGER NOT NULL CHECK (revision >= 1),
  write_token TEXT NOT NULL
);
CREATE INDEX libraries_owner ON libraries(owner);

-- Follow a publication series rather than pinning a version as imports do.
-- The internal series key is never supplied by or returned to a reader.
CREATE TABLE library_theories (
  library_id TEXT NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  series_id TEXT,
  builtin_id TEXT,
  CHECK ((series_id IS NULL) <> (builtin_id IS NULL)),
  PRIMARY KEY (library_id, position),
  UNIQUE (series_id, library_id),
  UNIQUE (builtin_id, library_id)
);

-- Removing the last edition ends that history, even if the draft is later
-- published anew. A library must never prevent deletion of a publication.
CREATE TRIGGER library_series_removed AFTER DELETE ON publications
WHEN NOT EXISTS (
  SELECT 1 FROM publications
  WHERE COALESCE(series_id, draft_id) = COALESCE(OLD.series_id, OLD.draft_id)
)
BEGIN
  DELETE FROM library_theories WHERE series_id = COALESCE(OLD.series_id, OLD.draft_id);
END;
