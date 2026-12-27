-- Each account may keep one private set of Milo's learned counts.
CREATE TABLE IF NOT EXISTS milo_models (
  owner TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  revision TEXT NOT NULL,
  model TEXT NOT NULL
);
