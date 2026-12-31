-- Gacha wiki pages are the source of truth for banner membership (Ryan, 2026-12-30):
-- a unit a gacha's page lists is in that banner. One-off backfill of what the new
-- syncGachaBannersFromWikiMirror / syncPastBannersFromWiki (wiki-banner-sync.ts) compute
-- from the wiki mirror of 2026-12-28; the weekly sync keeps it current from here.
--
-- 1. Dynasty Fest split from RoyalFest. They are separate gachas: Dynasty Fest
--    (Emperor Cat + the seasonal ubers/super rares) and RoyalFest (Princess Cat + a
--    rotating uber selection + the Legend Rares). Everything was filed as "RoyalFest".
--    Units the RoyalFest page doesn't list lose that tag; Emperor Cat's home set moves.
-- 2. New labels for recurring gachas with no filter yet: "Buster Fest" (BUSTERFEST) and
--    "River City Clash Capsules" (its main/Red/White/Dark team pages).
-- 3. Other units their gacha page lists: Li'l Valkyrie, Li'l Valkyrie Dark, Trixi,
--    Agent Staal, Eternis, Good-Luck Ebisu -> Super Fest; Princess Kaguya, Twinstars,
--    Brainwashed Titan Cat -> Valentine Gals; seasonal Nenekos -> Metal Busters;
--    Medal King -> Nyanko Rangers; Coin Cat -> Summer Break Cats Paradise.
-- 4. pastBanners: kept tags the banner's current page no longer lists (shown as
--    "Previously in" on the site).
-- Statements only add labels / remove "RoyalFest", so re-running is a no-op.

UPDATE "Unit" SET "setName" = 'Dynasty Fest' WHERE "unitNumber" = 586 AND "setName" = 'RoyalFest';
UPDATE "Unit" SET "banners" = array_remove("banners", 'RoyalFest') WHERE "unitNumber" IN (228, 229, 230, 241, 242, 243, 274, 275, 276, 310, 314, 331, 332, 354, 438, 494, 526, 563, 564, 565, 566, 570, 584, 586, 587, 588, 589, 595, 614, 648, 666, 683, 693, 699, 711, 736, 737, 756, 759, 772, 773, 777, 786, 820);
UPDATE "Unit" SET "banners" = array_append("banners", 'Buster Fest') WHERE "unitNumber" IN (42, 43, 57, 59, 72, 75, 76, 83, 84, 86, 87, 105, 106, 107, 124, 135, 136, 138, 143, 170, 194, 196, 212, 240, 258, 261, 283, 286, 305, 316, 397, 436, 519, 533, 559, 620, 647, 649, 655, 660, 668, 674, 682, 686) AND NOT ('Buster Fest' = ANY("banners"));
UPDATE "Unit" SET "banners" = array_append("banners", 'Dynasty Fest') WHERE "unitNumber" IN (228, 229, 230, 241, 242, 243, 274, 275, 276, 302, 310, 330, 331, 332, 354, 438, 494, 526, 563, 564, 565, 566, 570, 584, 586, 587, 588, 589, 595, 614, 644, 648, 661, 666, 683, 687, 693, 699, 711, 714, 736, 737, 756, 759, 772, 773, 777, 786, 820) AND NOT ('Dynasty Fest' = ANY("banners"));
UPDATE "Unit" SET "banners" = array_append("banners", 'Metal Busters') WHERE "unitNumber" IN (228, 276, 332, 589) AND NOT ('Metal Busters' = ANY("banners"));
UPDATE "Unit" SET "banners" = array_append("banners", 'Nyanko Rangers') WHERE "unitNumber" IN (726) AND NOT ('Nyanko Rangers' = ANY("banners"));
UPDATE "Unit" SET "banners" = array_append("banners", 'River City Clash Capsules') WHERE "unitNumber" IN (43, 72, 85, 86, 87, 105, 107, 169, 171, 194, 203, 212, 257, 271, 272, 316, 359, 401, 417, 438, 496, 525, 607, 617, 618, 624, 625, 668, 692, 719, 721, 763, 774, 830, 874) AND NOT ('River City Clash Capsules' = ANY("banners"));
UPDATE "Unit" SET "banners" = array_append("banners", 'RoyalFest') WHERE "unitNumber" IN (143, 212, 271, 448, 449, 450, 451, 455, 461, 463, 478, 481, 493, 496, 544, 619, 633, 682) AND NOT ('RoyalFest' = ANY("banners"));
UPDATE "Unit" SET "banners" = array_append("banners", 'Summer Break Cats Paradise') WHERE "unitNumber" IN (375) AND NOT ('Summer Break Cats Paradise' = ANY("banners"));
UPDATE "Unit" SET "banners" = array_append("banners", 'Super Fest') WHERE "unitNumber" IN (435, 484, 520, 758, 810, 886, 887) AND NOT ('Super Fest' = ANY("banners"));
UPDATE "Unit" SET "banners" = array_append("banners", 'Valentine Gals') WHERE "unitNumber" IN (138, 351, 694) AND NOT ('Valentine Gals' = ANY("banners"));
UPDATE "Unit" SET "pastBanners" = ARRAY['Lunar New Year']::TEXT[] WHERE "unitNumber" = 82; -- Blue Shinobi
UPDATE "Unit" SET "pastBanners" = ARRAY['Nyanko Rangers']::TEXT[] WHERE "unitNumber" = 184; -- Mr. Ninja
UPDATE "Unit" SET "pastBanners" = ARRAY['June Bride of the Devil']::TEXT[] WHERE "unitNumber" = 248; -- Undead Cat
UPDATE "Unit" SET "pastBanners" = ARRAY['Nyanko Rangers']::TEXT[] WHERE "unitNumber" = 375; -- Coin Cat
UPDATE "Unit" SET "pastBanners" = ARRAY['Summer Break Cats']::TEXT[] WHERE "unitNumber" = 381; -- Farmer Cat
UPDATE "Unit" SET "pastBanners" = ARRAY['Valentine Gals']::TEXT[] WHERE "unitNumber" = 684; -- Brainwashed Fish Cat
UPDATE "Unit" SET "pastBanners" = ARRAY['Best of the Best']::TEXT[] WHERE "unitNumber" = 758; -- Trixi the Merc
UPDATE "Unit" SET "pastBanners" = ARRAY['Best of the Best Milestone Edition']::TEXT[] WHERE "unitNumber" = 783; -- Koneko
UPDATE "Unit" SET "pastBanners" = ARRAY['NEO Best of the Best']::TEXT[] WHERE "unitNumber" = 810; -- Agent Staal
