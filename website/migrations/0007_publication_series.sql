-- A history can span several private drafts. Old histories keep their first
-- draft's ID as the internal key, including during a rolling Worker upgrade.
ALTER TABLE publications ADD COLUMN series_id TEXT REFERENCES drafts(id);
ALTER TABLE drafts ADD COLUMN source_publication_id TEXT REFERENCES publications(id);
CREATE UNIQUE INDEX publication_series_edition
  ON publications(COALESCE(series_id, draft_id), edition);

-- These two Ordinals snapshots were published from distinct private drafts.
-- Keep both public IDs, both draft/revision links and all proof data intact.
-- Never infer a merger from a title. The release check reports any unexpected
-- additional editions for review instead of renumbering them silently.
UPDATE publications AS later
SET series_id = (SELECT draft_id FROM publications
                 WHERE id='45596dfb-ce56-4929-b13f-dad1c3649c15'),
    edition = 2
WHERE later.id='e3354fb1-f694-4f13-b398-bb5134264c3e'
  AND later.author='zurabjanelidze' AND later.edition=1
  AND EXISTS (
    SELECT 1 FROM publications earlier
    JOIN drafts a ON a.id=earlier.draft_id
    JOIN drafts b ON b.id=later.draft_id AND b.owner=a.owner
    WHERE earlier.id='45596dfb-ce56-4929-b13f-dad1c3649c15'
      AND earlier.author=later.author AND earlier.edition=1
      AND earlier.published_at < later.published_at AND a.id <> b.id
      AND NOT EXISTS (SELECT 1 FROM publications other
                      WHERE other.draft_id IN (a.id, b.id) AND other.edition>1)
  );
