-- NULL awaits inspection. An empty value has no complete generation record.
-- A positive result is bound to the immutable, checked edition, never a draft.
ALTER TABLE publications ADD COLUMN ada_source_hash TEXT
  CHECK (ada_source_hash IS NULL OR length(ada_source_hash) IN (0,64));
UPDATE publications SET ada_source_hash=''
  WHERE instr(raw,'// @proofs v1 ')=0
    OR (instr(raw,'"strategySeal"')=0 AND instr(raw,'"originSeal"')=0);
CREATE INDEX publication_origins_pending ON publications(id) WHERE ada_source_hash IS NULL;

-- A cover overlay never changes the snapshot. Invalidate if the underlying
-- manuscript or the inventory of confirmed claims is ever replaced.
CREATE TRIGGER publication_origins_reset AFTER UPDATE OF raw, proof_stats ON publications
WHEN NEW.raw IS NOT OLD.raw
  OR json_extract(NEW.proof_stats,'$.sourceHash') IS NOT json_extract(OLD.proof_stats,'$.sourceHash')
  OR json_extract(NEW.proof_stats,'$.stamps') IS NOT json_extract(OLD.proof_stats,'$.stamps')
BEGIN
  UPDATE publications SET ada_source_hash=NULL WHERE id=NEW.id;
END;
