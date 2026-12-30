-- The proof report remains independent. A new edition and its download
-- commit together. Backfill can replace the ZIP without changing the edition.
CREATE TABLE IF NOT EXISTS publication_python (
  publication_id TEXT PRIMARY KEY REFERENCES publications(id) ON DELETE CASCADE,
  edition INTEGER NOT NULL,
  ancestors TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  checker_version TEXT NOT NULL,
  format INTEGER NOT NULL,
  provenance TEXT NOT NULL CHECK (provenance IN ('publisher','library')),
  payload_hash TEXT NOT NULL,
  parts INTEGER NOT NULL CHECK (parts BETWEEN 1 AND 128)
);

-- Small base64 chunks keep the deployment SQL below D1's statement limit.
CREATE TABLE IF NOT EXISTS publication_python_parts (
  publication_id TEXT NOT NULL REFERENCES publication_python(publication_id) ON DELETE CASCADE,
  part INTEGER NOT NULL CHECK (part BETWEEN 0 AND 127),
  data TEXT NOT NULL CHECK (length(data) BETWEEN 1 AND 80000),
  PRIMARY KEY (publication_id,part)
);
