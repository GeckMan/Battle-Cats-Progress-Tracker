-- Full banner/set/source audit against the wiki mirror (2026-12-29, Ryan asked to
-- re-verify everything). Fixes where the wiki agrees with itself in 2+ places.

-- 1. Duplicate "UBERFEST" label. 888_1 (#887) got setName "UBERFEST" from the wiki's
--    Release Order spelling, then the 10 Uber Fest exclusives picked "UBERFEST" up as a
--    second banner tag next to "Uber Fest" (two entries for one gacha in the filters).
--    Same rename 20260711000001 did for the legacy code; the sync now reuses our label.
UPDATE "Unit"
SET "banners" = (SELECT array_agg(DISTINCT CASE WHEN b = 'UBERFEST' THEN 'Uber Fest' ELSE b END) FROM unnest("banners") AS b)
WHERE 'UBERFEST' = ANY("banners");
UPDATE "Unit" SET "setName" = 'Uber Fest' WHERE "setName" = 'UBERFEST';

-- 2. Lizard Cat (#7): Normal cat from Empire of Cats (its wiki page and the Release
--    Order), not a Summer Break Cats unit (that gacha page lists Kabuto/Kuwagata Cat and
--    eggs only). Legacy family-clustering tag. BANNER_EXCLUSIONS keeps it off.
UPDATE "Unit" SET "setName" = NULL, "banners" = array_remove(array_remove("banners", 'Summer Break Cats'), 'Summer Break Capsules')
WHERE "unitNumber" = 7 AND "name" = 'Lizard Cat';

-- 3. Cheetah Cat (#673): unobtainable (wiki {{Unobtainable}}, Release Order
--    "Unobtainable", source already UNOBTAINABLE) but tagged Epic Fest + Super Fest.
--    The EPICFEST page doesn't list it. BANNER_EXCLUSIONS keeps it off.
UPDATE "Unit" SET "setName" = NULL, "banners" = array_remove(array_remove("banners", 'Epic Fest'), 'Super Fest')
WHERE "unitNumber" = 673 AND "name" = 'Cheetah Cat';

-- 4. Meowla Meowla (#175): drop from the Survive! Mola Mola! Collaboration Event per its
--    own wiki page AND the Release Order ("Drop - Survive! Mola Mola!"). The franchise is
--    already a confirmed collab (Baby Mola #173, Mola King #174), so it joins that set.
UPDATE "Unit"
SET "isCollab" = true,
    "setName" = COALESCE("setName", 'Survive! Mola Mola! Collaboration'),
    "banners" = (SELECT array_agg(DISTINCT b) FROM unnest(COALESCE("banners", ARRAY[]::TEXT[]) || ARRAY['Survive! Mola Mola! Collaboration']) AS b)
WHERE "unitNumber" = 175 AND "name" = 'Meowla Meowla';
