-- Sets v7 lost the origin of 2.165 when Principles moved the named
-- theorem "equality implies equivalence" from line 460 to 459. Only that
-- resolved address changed in the proof keys. Restore attribution for the
-- two compared snapshots only. Leave raw files, reports and ZIPs intact.
UPDATE publications AS current
SET ada_source_hash = json_extract(current.proof_stats,'$.sourceHash')
WHERE current.id = '98c839ec-ed6c-4d4a-b8fd-f0ba4e525af5'
  AND current.edition = 7 AND current.ada_source_hash = ''
  AND current.manuscript_hash = 'b55e0b954365698a4a634e4528c5ace01adb3a74c9b47e77cb822c554c5787bd'
  AND json_extract(current.proof_stats,'$.sourceHash') =
      '1f54b3e2c2509de98e38b749e659f0a11f7c969025fa4bbbd872ccfe70107c31'
  AND json_extract(current.proof_stats,'$.theorems') = 167
  AND json_extract(current.proof_stats,'$.confirmed') = 167
  AND json_array_length(current.proof_stats,'$.stamps') = 167
  AND EXISTS (
    SELECT 1 FROM publications AS prior
    WHERE prior.id = '3bc3ad6b-dd0f-46c3-b623-94e7a6f2117d' AND prior.edition = 6
      AND COALESCE(prior.series_id,prior.draft_id) = COALESCE(current.series_id,current.draft_id)
      AND prior.manuscript_hash = current.manuscript_hash
      AND prior.ancestors <> current.ancestors
      AND prior.ada_source_hash = 'd320f5fdd7c907424edb98dd731632b663ec7ef32bf0e23712da0697b6d34c0e'
      AND prior.ada_source_hash = json_extract(prior.proof_stats,'$.sourceHash')
      AND json_extract(prior.proof_stats,'$.stamps') = json_extract(current.proof_stats,'$.stamps')
  );
