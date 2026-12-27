-- Grant the exception once to the existing account. A later registration
-- or a name in a submitted cover must never change the workspace policy.
CREATE TABLE workspace_unlimited (
  owner TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE
);
INSERT INTO workspace_unlimited(owner)
  SELECT id FROM accounts WHERE username='zurabjanelidze';

-- Small manuscripts stay inline. One large save creates an immutable key
-- in drafts.raw which the publication transaction copies to publications.raw.
-- Keys are unique per save, even for two copies of the same manuscript.
CREATE TABLE workspace_source_parts (
  source TEXT NOT NULL,
  part INTEGER NOT NULL CHECK(part >= 0),
  data TEXT NOT NULL CHECK(length(data) BETWEEN 1 AND 1400000),
  PRIMARY KEY (source, part)
) WITHOUT ROWID;

-- A key can be held by one draft revision and its public snapshot.
-- Reclaim parts only after both references have gone away.
CREATE TRIGGER workspace_draft_changed AFTER UPDATE OF raw ON drafts
WHEN OLD.raw GLOB '@ada-source:*' AND OLD.raw IS NOT NEW.raw
BEGIN
  DELETE FROM workspace_source_parts WHERE source=OLD.raw
    AND NOT EXISTS (SELECT 1 FROM publications
      WHERE draft_id=OLD.id AND revision=OLD.revision AND raw=OLD.raw);
END;
CREATE TRIGGER workspace_draft_deleted AFTER DELETE ON drafts
WHEN OLD.raw GLOB '@ada-source:*'
BEGIN
  DELETE FROM workspace_source_parts WHERE source=OLD.raw;
END;
CREATE TRIGGER workspace_publication_changed AFTER UPDATE OF raw ON publications
WHEN OLD.raw GLOB '@ada-source:*' AND OLD.raw IS NOT NEW.raw
BEGIN
  DELETE FROM workspace_source_parts WHERE source=OLD.raw
    AND NOT EXISTS (SELECT 1 FROM drafts WHERE id=OLD.draft_id AND raw=OLD.raw);
END;
CREATE TRIGGER workspace_publication_deleted AFTER DELETE ON publications
WHEN OLD.raw GLOB '@ada-source:*'
BEGIN
  DELETE FROM workspace_source_parts WHERE source=OLD.raw
    AND NOT EXISTS (SELECT 1 FROM drafts WHERE id=OLD.draft_id AND raw=OLD.raw);
END;
