-- Counts belong to the checked replay. A missing value on an older ZIP
-- is distinct from a proof which uses no rule applications.
ALTER TABLE publication_python ADD COLUMN deductions INTEGER
  CHECK (deductions IS NULL OR (typeof(deductions)='integer' AND deductions >= 0));
