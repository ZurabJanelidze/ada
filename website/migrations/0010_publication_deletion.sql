-- A surviving history keeps its version numbers even if the latest edition
-- is removed. A completely removed history leaves no counter behind.
ALTER TABLE publications ADD COLUMN next_edition INTEGER CHECK(next_edition > edition);
CREATE INDEX draft_source_publication ON drafts(source_publication_id);

CREATE TRIGGER publication_removed AFTER DELETE ON publications
BEGIN
  UPDATE publications SET next_edition = COALESCE(OLD.next_edition, OLD.edition + 1)
  WHERE id = (SELECT id FROM publications
              WHERE COALESCE(series_id,draft_id) = COALESCE(OLD.series_id,OLD.draft_id)
              ORDER BY edition DESC LIMIT 1)
    AND edition < OLD.edition;

  -- Reconnect working copies to the surviving history. Deleting the last
  -- edition clears the link. Never change draft contents or revisions.
  UPDATE drafts SET source_publication_id = (
    SELECT id FROM publications
    WHERE COALESCE(series_id,draft_id) = COALESCE(OLD.series_id,OLD.draft_id)
    ORDER BY edition DESC LIMIT 1
  ) WHERE source_publication_id = OLD.id OR id = OLD.draft_id;
END;
