-- Keep the checked .ada snapshot and its proof fingerprint immutable.
-- A missing key inherits the value originally published with this edition.
CREATE TABLE IF NOT EXISTS publication_covers (
  publication_id TEXT PRIMARY KEY NOT NULL REFERENCES publications(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  cover TEXT NOT NULL CHECK (json_valid(cover) AND json_type(cover) = 'object'),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
