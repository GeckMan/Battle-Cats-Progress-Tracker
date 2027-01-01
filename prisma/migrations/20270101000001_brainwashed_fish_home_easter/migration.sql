-- Brainwashed Fish Cat (#684): home set Valentine Gals -> Easter Carnival. Its own wiki
-- page lists Easter Carnival first (then Valentine Gals, Gals of Summer Sunshine,
-- Excellent 4 Selection), and the current Easter Carnival page lists it, while the
-- current Valentine Gals page doesn't (it shows Brainwashed Axe/Bird/Titan). With
-- Valentine as home set, How to Obtain marked its own set "earlier lineup". Valentine
-- Gals stays as a banner tag and in pastBanners ("Previously in").
UPDATE "Unit" SET "setName" = 'Easter Carnival'
WHERE "unitNumber" = 684 AND "setName" = 'Valentine Gals';
