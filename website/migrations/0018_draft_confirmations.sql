-- Private editor attestations. Publication and catalogue queries never join
-- this table. Each kernel has one snapshot for the current draft revision.
CREATE TABLE draft_confirmations (
  draft_id TEXT NOT NULL REFERENCES drafts(id) ON DELETE CASCADE,
  kernel TEXT NOT NULL,
  revision INTEGER NOT NULL,
  version TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  checksum TEXT NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (draft_id, kernel)
) WITHOUT ROWID;

CREATE TRIGGER draft_confirmations_changed AFTER UPDATE OF owner, revision, raw ON drafts
WHEN OLD.owner IS NOT NEW.owner OR OLD.revision IS NOT NEW.revision OR OLD.raw IS NOT NEW.raw
BEGIN
  DELETE FROM draft_confirmations WHERE draft_id=OLD.id;
END;

-- Reuse the workspace's immutable, uniquely keyed gzip blocks. These keys
-- belong exclusively to a private snapshot, even if the draft is published.
CREATE TRIGGER draft_confirmations_replaced AFTER UPDATE OF payload ON draft_confirmations
WHEN OLD.payload GLOB '@ada-source:*' AND OLD.payload IS NOT NEW.payload
BEGIN
  DELETE FROM workspace_source_parts WHERE source=OLD.payload;
END;
CREATE TRIGGER draft_confirmations_deleted AFTER DELETE ON draft_confirmations
WHEN OLD.payload GLOB '@ada-source:*'
BEGIN
  DELETE FROM workspace_source_parts WHERE source=OLD.payload;
END;
