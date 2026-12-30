-- Private working documents and independently addressable public snapshots.
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT UNIQUE NOT NULL COLLATE NOCASE,
  salt TEXT NOT NULL,
  verifier TEXT NOT NULL,
  iterations INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  digest TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS session_owner ON sessions(owner);

CREATE TABLE IF NOT EXISTS throttle (
  bucket TEXT PRIMARY KEY NOT NULL,
  count INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS throttle_expiry ON throttle(expires_at);

CREATE TABLE IF NOT EXISTS drafts (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL REFERENCES accounts(id),
  title TEXT NOT NULL,
  raw TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 1),
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS owner_updated ON drafts(owner, updated_at DESC);

CREATE TABLE IF NOT EXISTS publications (
  id TEXT PRIMARY KEY NOT NULL,
  draft_id TEXT NOT NULL REFERENCES drafts(id),
  revision INTEGER NOT NULL,
  edition INTEGER NOT NULL CHECK (edition >= 1),
  author TEXT NOT NULL,
  title TEXT NOT NULL,
  raw TEXT NOT NULL,
  manuscript_hash TEXT NOT NULL,
  use_boolean INTEGER NOT NULL CHECK (use_boolean IN (0, 1)),
  parents TEXT NOT NULL,
  ancestors TEXT NOT NULL,
  summary TEXT NOT NULL,
  published_at TEXT NOT NULL,
  UNIQUE(draft_id, revision),
  UNIQUE(draft_id, edition)
);
CREATE INDEX IF NOT EXISTS manuscript_lookup ON publications(manuscript_hash);
CREATE INDEX IF NOT EXISTS recent_editions ON publications(published_at DESC);
