-- Hallowindy (#229) and Spooky Thundia (#230) were tagged "Xmas Gals" by the sync's
-- full-history banner step (a BCData Christmas gacha row lists them). The wiki
-- disagrees in two places: the Xmas Gals page's exclusive list doesn't include them,
-- and both units' own pages say they come from Halloween Capsules only.
-- BANNER_EXCLUSIONS in sync-bcdata.ts keeps the tag off on future syncs.
UPDATE "Unit" SET "banners" = array_remove("banners", 'Xmas Gals')
WHERE "unitNumber" IN (229, 230) AND 'Xmas Gals' = ANY("banners");
