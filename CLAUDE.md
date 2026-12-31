# Battle Cats Progress Tracker — Project Context

## Project Overview
A Battle Cats game progress tracker built with Next.js 16, React 19, TypeScript, Tailwind CSS 4, Prisma 7, PostgreSQL (Neon serverless), and NextAuth. Deployed to Vercel at `battlecatsprogress.app`.

## Deployment Workflow
**This is critical — do NOT ask the user to run commands. Handle everything autonomously.**

1. Make code changes in this repo
2. Run `npx tsc --noEmit` to verify TypeScript compiles
3. `git add` the relevant files (quote paths with parentheses like `"src/app/(app)/..."`)
4. `git commit` with conventional commit style (`feat:`, `fix:`, `refactor:`, etc.)
5. Hand the commit off as a patch (the sandbox can't push: Cowork policy allows only clone/fetch from GitHub):
   - Work in a fresh clone at origin/main in the sandbox (e.g. `git clone https://github.com/GeckMan/Battle-Cats-Progress-Tracker work`), NOT in the mounted repo — Ryan's PC script runs git there.
   - `git format-patch -1 -o <mounted repo>/_pending/` (or `-N` for N commits), then rename each file with a timestamp prefix, e.g. `20261229-1530-0001-fix-....patch`, so patches from different sessions apply in order.
   - Test it: `git am --keep-cr` onto another fresh clone at origin/main must apply cleanly. Preserve CRLF in files that have it.
   - **`_pending/`** = auto-push. Ryan's PC runs `scripts/autopush/auto-apply.ps1` every 5 minutes (Task Scheduler): `git am` → `npx tsc --noEmit` → `git push` → Neon retry commit → moves the patch to `_applied/<date>/`. Failures go to `_failed/` with a `.log` saying why.
   - **`_review/`** = waits for Ryan. Use it for anything that deletes rows, touches player progress (crowns, medals earned, `User*Progress`), changes how a sync step decides things for many units, adds a new collab franchise, or where sources disagree. Tell Ryan what's there; he approves by moving the file into `_pending/`.
   - Check the result next session: `scripts/autopush/auto-apply.log`, `_failed/`, and `_pending/BLOCKED.txt` (written when Ryan's repo isn't on a clean, up-to-date main).
   - `scripts/safe-push.sh` is from when sandbox pushes worked; it no longer applies.

The build script (`package.json`) runs: `prisma generate && prisma migrate deploy && next build`

**Network limitations:** This sandbox cannot make outbound internet requests. That means `prisma generate`, `prisma migrate`, `npm install`, `vercel` CLI, and GitHub API calls do NOT work here. But `git push` does work, and Vercel runs the full build remotely. So the workflow is: write code → push → Vercel builds.

**Neon cold starts:** after every push, a SECOND empty commit is pushed (`chore: retrigger deploy (Neon cold start)`): the first deploy wakes the sleeping Neon DB, the second succeeds. The auto-apply script does this itself; don't put retry commits in patches.

After handing off a patch, tell Ryan: "Queued in _pending — your PC will push it within ~5 minutes, then Vercel builds (~90s)." This sandbox can't reach battlecatsprogress.app or the Vercel/GitHub APIs to check build status; the `screenshots` and `site-data` branches show the result after deploy.

## Git Remote
- GitHub: `GeckMan/Battle-Cats-Progress-Tracker`
- Auth: PAT embedded in remote URL (already configured)
- Branch: `main` (single branch)
- Vercel: Connected to GitHub, auto-deploys on push to `main`

## Tech Stack
- **Framework:** Next.js 16 App Router
- **Language:** TypeScript, React 19
- **Styling:** Tailwind CSS 4 (dark theme default, NERV theme optional)
- **ORM:** Prisma 7 with PostgreSQL (Neon serverless, pooled connection)
- **Auth:** NextAuth with credentials provider
- **Hosting:** Vercel (auto-deploy from GitHub)
- **Database:** Neon PostgreSQL (`ep-cool-hill-a425g0bc-pooler.us-east-1.aws.neon.tech`)

## Key Architecture
- App Router groups: `(app)` for authenticated routes, root for login/signup
- Sidebar navigation with `AppSidebar` component
- Right panel (`RightPanelWrapper`) for unit details
- Theme system: `[data-theme="nerv"]` CSS attribute selector, `ThemeProvider` context, localStorage + DB sync
- Unit data: seeded from scripts, with rarity levels (Normal → Legend Rare), form levels (F1/F2/TF/UF)
- Social features: friend system, progress comparison, unit comparison

## Theme System
- **Default:** Dark theme with warm amber accents
- **NERV:** Evangelion-inspired CRT terminal aesthetic (opt-in via Settings)
  - CSS overrides in `src/app/nerv-theme.css`
  - Theme context in `src/lib/theme-context.tsx`
  - API endpoint: `src/app/api/settings/theme/route.ts`
  - CRT effects (scanlines, vignette) via CSS pseudo-elements on body — NOT DOM nodes
  - Performance: no universal `*` selectors, no body-level animations

## File Structure (key paths)
```
prisma/schema.prisma          — Database schema
src/app/(app)/                — Authenticated app routes
src/app/(app)/layout.tsx      — App layout (ThemeProvider, sidebar, right panel)
src/app/(app)/units/          — Units page
src/app/(app)/dashboard/      — Dashboard
src/app/(app)/settings/       — Settings (includes theme toggle)
src/app/(app)/social/[username]/units/         — Friend's unit list (read-only)
src/app/(app)/social/compare/[username]/units/ — Side-by-side unit comparison
src/app/layout.tsx            — Root layout (fonts, global CSS)
src/app/nerv-theme.css        — NERV theme overrides
src/lib/theme-context.tsx     — Theme React context
src/lib/auth-options.ts       — NextAuth config
src/lib/prisma.ts             — Prisma client
src/components/               — Shared components
scripts/                      — Data seeding and medal scripts
```

## Commit Style
```
feat: add unit comparison view — see what friends have that you don't
fix: pass route context to NextAuth handler in POST wrapper
feat: add long-press to open unit info on mobile
```

## BCData Auto-Sync
Game data (units, legend stages, meow medals) is synced from [fieryhenry/BCData](https://git.battlecatsmodding.org/fieryhenry/BCData.git).

- **Script:** `scripts/sync-bcdata.ts` — clones BCData, finds latest EN version, upserts units + legend stages + meow medal catalog
- **GitHub Action:** `.github/workflows/sync-bcdata.yml` — runs weekly (Monday 6AM UTC) or manually via workflow_dispatch
- **Data source:** `game_data/en/<version>/DataLocal/` and `resLocal/` folders (older BCData snapshots use a flat `<version>en/` layout instead — the script falls back to that automatically)
- **Unit names:** parsed from `resLocal/Unit_Explanation{N}_en.csv` (pipe-delimited, line per form)
- **Rarity:** read authoritatively from `unitbuy.csv` column 13 (verified against the `bcsfe` community save-editor's own column mapping), sanity-checked against known tier distributions, with a scored fallback scan of `unitbuy.csv`/`nyankoPictureBookData.csv` columns if column 13 looks wrong, and a further fallback that searches older cloned BCData versions if the current version's CSVs lack rarity entirely (this happened for real starting around BCData v15.4.0, which dropped rarity from its CSVs). ID-range guessing (Normal 0-8, Special 9-56, default Rare) only kicks in as an absolute last resort if every one of those strategies fails, and even then never overwrites an existing `category` value.
- **Legend stages:** parsed from `resLocal/Map_Name.csv` (pipe-delimited subchapter names)
- **Meow medals:** parsed from `resLocal/medalname.tsv` (tab-delimited `name\tdescription`, one row per medal, in the same order as `DataLocal/medallist.json`'s `iconID` array — used as sortOrder and as the `Medal_NNN.png` image index). Matches existing rows by normalized name (star glyphs/whitespace stripped, plus a small `MEDAL_NAME_ALIASES` list for known cross-source spelling variants — see below), not exact string equality — a `consolidateDuplicateMedals()` step runs before every sync as a self-healing safety net in case duplicates ever reappear. Replaces the old `scripts/import-meow-medals-miraheze.ts` wiki scraper as the source of truth for names/descriptions; that script is now legacy/manual-fallback only. Does not touch the `autoKey` field (separate hand-curated auto-completion system). After every sync, the final `MeowMedal` row count is checked against `medalname.tsv`'s own count — a mismatch (added 2026-10-03, after a "Newton"/"Newtone" duplicate sat undetected with nothing ever checking this) logs a `levenshteinDistance`-based scan over every medal name pair for near-duplicates (edit distance ≤ 2) straight into the log, so a future spelling-variant duplicate is pointed at directly instead of requiring someone to manually count medals in-game and report a mismatch before anyone notices.
- **Meow medal artwork:** BCData has no images at all, only text/JSON — `scripts/sync-medal-images.ts` runs right after `sync-bcdata.ts` in the same workflow and downloads artwork for any medal missing a local file in `public/medals/` from the Battle Cats wiki's Meow_Medals page. The workflow then commits any newly-downloaded PNGs back into the repo (`permissions: contents: write`), so new medal art ships with the next deploy automatically. Best-effort — if the wiki hasn't been updated yet for a brand-new medal, it just logs a warning and leaves that one image missing until a later run finds it.
- **Required secrets:** `DATABASE_URL` and `DIRECT_DATABASE_URL` must be set in GitHub repo secrets
- **Collab classification:** `isCollab`/`source`/`setName` are detected from real gacha banner history (`GatyaDataSet{E,N,R}1.csv`'s コラボ label plus a `battlecatsultimate/bcu-assets` category cross-check), extended additively to new units in an already-known franchise/event family, and never guessed for a brand-new franchise — that always needs a human/AI to confirm via the unit's own wiki page and add it to the relevant curated list (`MANUALLY_VERIFIED_NOT_COLLAB`, `BCU_KNOWN_COLLAB_CATEGORIES`, `GACHA_EVENT_NAMES`, or `CONFIRMED_REAL_COLLAB_FRANCHISES` in `scripts/fetch-collab-verification-pages.ts`). A unit obtained via stamp/login/drop/serial-code (never in gacha banner data) structurally can't be auto-detected either way — same manual-confirmation requirement.
- **Source backfill from the wiki:** `syncSourceFromReleaseOrder()` fetches the Battle Cats Wiki's "Cat Release Order" page (MediaWiki `action=parse` API) and fills any unit's still-null `source` field when every obtaining-method line on that unit's wiki row resolves unambiguously to the same value via a prefix map (Rare/Event Cat Capsules, Stamp Reward, Daily Login, Special Sale, External App, Campaign, Drop, Catnip Challenges) or the `STORY_CHAPTER_CLEAR` regex (units unlocked by clearing a specific story chapter, e.g. Cat God the Great from Cats of the Cosmos Chapter 2). Fixes the class of bug where a unit already has a `setName` (from family-clustering) but no `source`, which used to render "How to Obtain: Unknown" in the UI regardless — `source` alone drives that main line, `setName` is only ever a secondary line underneath. Only fills already-null fields, only adopts an EXISTING setName via word-overlap match (never invents a new one), and never touches `isCollab` — collab-sounding wiki text is logged as a lead only, same manual-confirmation bar as everywhere else. For any unit whose Release Order row still doesn't resolve, it also fetches that unit's own dedicated wiki page (same approach as `fetch-collab-verification-pages.ts`) and logs its intro paragraph alongside the ambiguous table text — the Release Order table is a wiki-maintained summary and can omit context an individual page has (confirmed case: Superfeline's row doesn't mention it's gated behind clearing Cats of the Cosmos Chapter 3, but its own page does). This fallback is read-only/best-effort and never writes `source` from that less-structured prose.
- **Japanese-exclusive detection:** `syncJapaneseExclusiveFlag()` fetches the Battle Cats Wiki's "Category:Japanese Exclusive Content" listing (MediaWiki `action=query&list=categorymembers` API) and reclassifies a unit's `source` to `UNOBTAINABLE` when its wiki page is in that category AND its current `source` is one of the "looks real but might be JP-only" values (Daily Login, Stage Drop, Stamp Reward, Special Sale, External App, Event/Rare Cat Capsule, Gamatoto Expedition, Event Poster, Cat Guide Unlock). Closes the class of bug where a unit has a genuinely real, structured historical obtain mechanism that nonetheless never ran outside BCJP — confirmed live 2026-08-20 for both God (#141, JP-exclusive 11.5 Anniversary Daily Bonus) and Droid Cat (#77, JP-exclusive Google Android Collaboration Event drop), both of which the default Units grid was showing despite the wiki's own "JAPANESE EXCLUSIVE" banner on each page. Runs right after `syncSourceFromReleaseOrder()` so it sees that function's freshly-filled sources too. Never overwrites an existing `UNOBTAINABLE` source (no-op) and never touches `isCollab`/`setName`/`banners`. A unit with `source: null` is left for `syncSourceFromReleaseOrder()`/manual review rather than jumped ahead of that pipeline; a unit with a source outside the eligible list is logged for a manual look instead of auto-corrected. Matches category-page titles to units by exact (name, category) pair — the same title format `syncSourceFromReleaseOrder()`'s own wiki-page fetches use — and skips (never guesses at) any title that doesn't resolve to exactly one unit; most of the ~625 category members are stage/feature pages, not units, and are silently skipped by design.
- **Review-worthy findings surface loudly, not silently:** every coverage check in `sync-bcdata.ts` (unclassified units, existing-collab-flag evidence mismatches, Brainwashed Cats coverage, Great Advent milestone coverage, and untranslated/placeholder-looking unit names) accumulates into a `reviewWarningCount`. A nonzero count at the end of a run doesn't block or undo any of that run's writes, but does emit a GitHub Actions `::warning::` annotation and set a nonzero exit code — which `sync-bcdata.yml` turns into an overall failed job (via `continue-on-error` + a final check-and-fail step, so the medal-image sync/commit still happens either way) and GitHub's default failure-notification email, instead of a plain green checkmark nobody opens.
- **New-content detection now confirms before writing, not after:** two heuristic "guess what's new" checks used to write straight to the DB and rely on someone noticing a mistake afterward — the Zero Legends forward-scan (walks `Map_Name.csv` past the last known ZL name, guessing anything that isn't SoL/UL/a recognized non-legend pattern is a new ZL chapter) and the fact that no check ever asked "is this brand-new unit possibly an uncaught real-world collab?" The first one actually got it wrong: "Koneko Takes the Stage" was auto-written as a new ZL subchapter 2026-09-28, went live on the site, and needed a manual cleanup migration once Ryan noticed it wasn't real. As of 2026-09-29: the ZL forward-scan only ever logs a candidate + increments `reviewWarningCount`, never pushes it into `subchapters` — a human confirms via the wiki/in-game and promotes the name into `ZL_KNOWN_NAMES` (in order) to make it live, the same confirm-before-trust bar collab franchises already used. Separately, `checkNewUnitsForMissingCollabSignal()` runs right after `syncCollabFlags()` on just this run's brand-new units (not the whole roster, to stay low-noise) and flags any with zero gacha-banner history at all — structurally invisible to every other isCollab check in this file, which is exactly the pattern behind 7 real collabs (Neo Mushroom Garden, Mentori, Pikotaro, LINE Pokopang!, Betakkuma, Godzilla, World Trigger — migration `20260929000002`) sitting unflagged for months until a player reported it. Both changes trade a cycle of latency on genuinely-new content for never writing something wrong to a player's screen unreviewed.
- **Miraheze wiki fetches have been getting HTTP 403'd since ~2026-08-24:** `fetchWikiPageHtml()`/`fetchCategoryMembers()` (used by `syncSourceFromReleaseOrder()`, `syncJapaneseExclusiveFlag()`, `syncCatGuideOrder()`, and the Zero Legends crown-data scrape) started getting flat-out rejected by battlecats.miraheze.org around 2026-08-24 — confirmed via GitHub Actions logs: run `80829303280` on 2026-07-21 fetched every wiki page cleanly, every run since (including `98611812371` on 2026-09-28) gets HTTP 403 on all of them. Almost certainly collateral damage from Miraheze (which sits behind Cloudflare) tightening bot-management rules against the industry-wide surge in AI-crawler traffic through mid/late 2026 — GitHub Actions runners live on well-known datacenter IP ranges, which is exactly what those rules target; this has nothing to do with our request volume (a handful of requests, once a week). Two responses so far: (1) `WIKI_USER_AGENT` (above `fetchWikiPageHtml()`) was changed from a bare, contact-less token to one that follows MediaWiki's own User-Agent policy (identifies the app + a way to reach us) — a good-faith fix that may or may not be enough to get past a Cloudflare-level IP/fingerprint block, since we have no way to test that from a sandbox with no network access either. (2) A bare fetch failure (as opposed to a page that fetched fine but parsed to 0 rows/members, which usually means the wiki's markup changed and is still worth a look) on the Release Order page or the Japanese-Exclusive-Content category no longer counts toward `reviewWarningCount` — it's an external dependency being unreachable, not something actionable by re-reading the same "HTTP 403" line every single week, and was burying genuinely new coverage findings (like new units or setName conflicts) under a wall of an already-known, unfixable-from-our-end condition. It's still logged loudly in the step's own log either way. If Miraheze's block ever lifts, these three enrichment steps will silently start working again with no code change needed; if it's a permanent policy, worth reaching out to Miraheze about an allowlist for a legitimate, extremely low-volume weekly bot.

- **Wiki mirror + wiki-driven sync (2026-11-17):** Miraheze allowlisted our GitHub runners (Phorge task, Jenny_on_Wiki). `Mirror wiki` (`scripts/pull-wiki-local.ts`) runs every other day and mirrors wikitext to the `wiki-data` branch — incremental via `list=recentchanges` (a few requests), full rescan monthly or with `FULL=1`. A successful mirror triggers `Sync BCData`, which then follows the wiki where it agrees with itself: adds EN-released units BCData lacks and hides early-shipped unreleased collab units (`wiki-unit-sync.ts`), form names (`wiki-form-sync.ts`), banner tags (`wiki-banner-sync.ts`), sources from the Cat Release Order and set names where 2+ wiki places agree, with exception lists (`wiki-release-order-sync.ts`), Zero Legends chapters (`wiki-legend-sync.ts`). `Site data export` then snapshots the game tables (no player data) to the `site-data` branch so the sandbox can read what the live site holds: `git fetch origin site-data`.

- **Gacha pages are the source of truth for banners (Ryan, 2026-12-30):** if a gacha's wiki page lists a unit (`{{GachaDescription}}`, or `{{GachaList}}` minus base filler), the unit gets that banner tag (`wiki-banner-sync.ts`, `PAGE_LABELS` for names that differ). Tags are never removed for rotating out; instead `Unit.pastBanners` records tags the current page no longer lists, shown as "Previously in" under How to Obtain. Exceptions: Best of the Best / NEO follow their page exactly; `BANNER_EXCLUSIONS` in sync-bcdata.ts. Dynasty Fest and RoyalFest are separate labels; one-off New Year / Selection / Clearance pages deliberately get no label.

To run manually: `npx tsx ./scripts/sync-bcdata.ts` (needs DATABASE_URL env var), then `npx tsx ./scripts/sync-medal-images.ts` to backfill any missing artwork.

## Common Gotchas
- Paths with parentheses need quoting in bash: `"src/app/(app)/layout.tsx"`
- Neon cold starts can cause Prisma timeouts — retry usually works
- Prisma generated client is checked into `src/generated/prisma/` — gets regenerated during Vercel build
- `filelist.txt` is a large auto-generated file, don't bother staging it
- Stale `.git/*.lock` files (HEAD.lock, index.lock, ORIG_HEAD.lock) can be left behind by a crashed git process in the mounted folder and block every git command; if `pgrep -x git` shows nothing running, they're safe to remove
- Chat digests (`reports/chat-digest-*.md`) live on the separate `bug-digests` branch, not main, so main doesn't move between your sessions; read them with `git fetch origin bug-digests && git show origin/bug-digests:reports/<file>`
