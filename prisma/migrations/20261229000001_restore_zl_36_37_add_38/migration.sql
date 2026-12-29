-- Zero Legends 36 Six Flans, 37 Noodle Nirvana (Version 15.7, EN 2026-10-27) and
-- 38 Boogie Boroughs (Version 16.0, EN 2026-12-08). Reported missing 2026-12-18 by
-- cliff (site chat) and Setredid (Discord). 36-37 had been live since 2026-11-17 via
-- the wiki step, then dropped when BCData 16.0.0 started listing their names: the
-- wiki step deferred to the forward scan, which only logs candidates, and the stale
-- cleanup removed the rows (and any crowns players had set on them). The sync now
-- lists all three in ZL_KNOWN_NAMES, always includes wiki-confirmed chapters, and
-- never deletes subchapters that have player progress.
-- All three are "available up to 1 crown" per the wiki, like chapters 18-35.
-- Idempotent (unique sagaId + displayName); the next sync upserts the same rows.
INSERT INTO "LegendSubchapter" ("id", "sagaId", "displayName", "sortOrder", "maxCrowns")
SELECT v.id, s."id", v.name, v.sort, 1
FROM "LegendSaga" s
CROSS JOIN (VALUES
  ('zl-36-six-flans', 'Six Flans', 35),
  ('zl-37-noodle-nirvana', 'Noodle Nirvana', 36),
  ('zl-38-boogie-boroughs', 'Boogie Boroughs', 37)
) AS v(id, name, sort)
WHERE s."displayName" = 'Zero Legends'
ON CONFLICT ("sagaId", "displayName") DO UPDATE SET "sortOrder" = EXCLUDED."sortOrder", "maxCrowns" = 1;
