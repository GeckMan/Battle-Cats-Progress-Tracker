-- shroomp (site chat, 2026-12-02). Each Brainwashed cat's own wiki page lists the
-- seasonal gachas it's in; the three groups are:
--   BW Cat / Tank / Cow     -> Halloween Capsules, June Bride (+ Ultra 4 Selection)
--   BW Axe / Bird / Fish    -> Easter Carnival, Valentine Gals, Gals of Summer Sunshine (+ Excellent 4 Selection)
--   BW Gross / Lizard / Titan -> Xmas Gals, White Day Capsules, Gals of Summer Blue Ocean (+ Miracle 4 Selection)
-- (The "4 Selection" gachas aren't tracked as sets on the site.) Each keeps the
-- "Brainwashed Cats" tag. Fixes: BW Cat/Tank gain June Bride; BW Axe/Bird/Fish gain
-- Easter Carnival; BW Fish leaves Halloween (home set -> Valentine Gals, like Axe);
-- BW Gross/Lizard/Titan gain White Day; BW Titan leaves Valentine Gals (home set ->
-- Xmas Gals, its group's earliest event).
UPDATE "Unit" SET "banners" = ARRAY['Brainwashed Cats','Halloween Capsules','June Bride'] WHERE "unitNumber" IN (629, 636, 662);
UPDATE "Unit" SET "banners" = ARRAY['Brainwashed Cats','Easter Carnival','Valentine Gals','Gals of Summer Sunshine'] WHERE "unitNumber" IN (645, 667, 684);
UPDATE "Unit" SET "banners" = ARRAY['Brainwashed Cats','Xmas Gals','White Day Capsules','Gals of Summer Blue Ocean'] WHERE "unitNumber" IN (654, 688, 694);
UPDATE "Unit" SET "setName" = 'Valentine Gals' WHERE "unitNumber" = 684 AND "setName" = 'Halloween Capsules';
UPDATE "Unit" SET "setName" = 'Xmas Gals' WHERE "unitNumber" = 694 AND "setName" = 'Valentine Gals';

-- Horde of Cats: Killer Cat (#319), Killer Tank Cat (#695) and Killer Gross Cat
-- (#785, "Killer Legs") all drop from it per their wiki pages, alongside Killer
-- Cowbird Cat (#852), which was the only one filed there.
UPDATE "Unit"
SET "setName" = 'Horde of Cats',
    "banners" = (SELECT array_agg(DISTINCT b) FROM unnest(COALESCE("banners", ARRAY[]::TEXT[]) || ARRAY['Horde of Cats']) AS b)
WHERE "unitNumber" IN (319, 695, 785) AND "setName" IS NULL;
