-- Banner tags a unit keeps from an earlier run that the banner's current wiki page no
-- longer lists. Filled by syncPastBannersFromWiki (wiki-banner-sync.ts); shown on the
-- Units page as "Previously in" under How to Obtain (Ryan, 2026-12-30).
ALTER TABLE "Unit" ADD COLUMN "pastBanners" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
