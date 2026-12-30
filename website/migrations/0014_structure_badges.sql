-- Derived from each snapshot's own formal lines. No manuscript, proof
-- certificate, revision, timestamp or edition identifier is rewritten.
ALTER TABLE drafts ADD COLUMN structure_lines TEXT;
ALTER TABLE publications ADD COLUMN structure_lines TEXT;
