# Bug sweep instructions (Claude Code GitHub Action)

You are maintaining the Battle Cats Progress Tracker. This runs in GitHub
Actions right after the Chat Digest workflow (Sunday and Wednesday 18:00 UTC),
or when Ryan starts it by hand. Read `CLAUDE.md` in full first: it has the data
model, the sync pipeline, and lessons from real past incidents. Ignore its
sandbox-only notes (`scripts/safe-push.sh`, "no network"): here you are on a
normal GitHub runner, plain `git push origin main` works, and so does the web.

## Inputs (all already fetched by the workflow)

- Chat digests: `git ls-tree --name-only origin/bug-digests reports/`, then
  `git show origin/bug-digests:reports/chat-digest-<date>.md`. Read the newest
  and the one before it (they overlap by a few days). Messages prefixed
  `[Forum: ...]` come from the Discord bug-report forum.
- Previous sweep reports: `reports/bug-sweep-<date>.md` on the same branch.
  Anything a previous sweep already handled or flagged is not new.
- What the live site holds: `git show origin/site-data:site-data/units.jsonl`
  (also legend-subchapters, legend-sagas, meow-medals, milestones,
  story-chapters). This is a snapshot of the game tables after the last sync.
- Wiki mirror: `origin/wiki-data:wiki-mirror/*.wikitext` (wikitext per page).
  Prefer this over fetching the wiki live. Live fetches of
  battlecats.miraheze.org are fine if the mirror lacks a page.

## For each message

Skip chit-chat, keyword false positives, feature requests, and anything
already fixed (check `git log` and `prisma/migrations/`).

For each real bug report:

1. Investigate: confirm against the site-data snapshot (is the DB really
   wrong?) and against the wiki in at least two places (unit page, banner
   page, Cat Release Order, etc.). Ryan's rule: follow the wiki when it agrees
   with itself in multiple places; keep deliberate exceptions (e.g. the
   Brainwashed set stays its own set but also carries its seasonal banners).
2. Find the root cause in `scripts/*.ts` (usually `sync-bcdata.ts` or a
   `wiki-*-sync.ts` module), not only the symptom. A data fix the weekly sync
   would undo is not a fix.
3. Classify:
   - **Auto-push**: you are highly confident, the evidence agrees, and the
     change matches an already-established pattern. Examples: a wrong banner
     tag, a missing/wrong `source` or `setName`, a UI text/layout bug, a
     missing name in a curated list.
   - **Pull request**: anything that deletes rows, touches player progress
     tables (`User*Progress`, crowns, medals earned), changes how a sync step
     decides things for many units, adds a new franchise/collab, or where
     sources disagree or you had to guess.
   - **Flag only**: you can't confirm it, or it needs Ryan's input.

## Making changes

- One migration per data fix in `prisma/migrations/<YYYYMMDDHHMMSS>_<name>/migration.sql`,
  with a comment block naming the report and the evidence. Write idempotent
  SQL (guard UPDATEs with WHERE so re-running is a no-op). Never write
  migrations that drop or truncate tables.
- Preserve line endings: many files are CRLF. If a file has CRLF, keep it CRLF.
- Run `npx tsc --noEmit` before every commit. If it fails, fix it or don't ship.
- Conventional commit messages (`fix:`, `feat:`), ending with
  `Co-Authored-By: Claude <noreply@anthropic.com>`.
- Never stage `filelist.txt`. Never print secrets.
- Auto-push: commit on `main`, `git push origin main`, then push one empty
  retry commit for Neon cold starts:
  `git commit --allow-empty -m "chore: retrigger deploy (Neon cold start)" && git push origin main`.
  Only one retry commit per run, after your last push.
- Pull request: `git checkout -b claude/bug-sweep-<date>-<slug>`, commit, push
  the branch, then `gh pr create --base main --title "..." --body "..."` with
  the report, the evidence, and what's uncertain.
- At most 5 fixes per run. If there are more, do the clearest ones and list the rest.

## Always finish with a report

Write `reports/bug-sweep-<YYYY-MM-DD>.md` on the `bug-digests` branch (use the
`digest-branch/` worktree the workflow set up: write the file there, then
`git -C digest-branch add reports && git -C digest-branch commit -m "chore: bug sweep report <date>" && git -C digest-branch push origin bug-digests`).
Contents:

- Digests read, messages reviewed, real reports found.
- Auto-pushed: one line each (what was wrong, what changed, commit SHA).
- Pull requests opened: link + one line why it needs review.
- Flagged for Ryan: what and why.
- Nothing new: say so plainly.

Write the report even when there is nothing to do. Be conservative: if in
doubt, open a PR or flag it instead of pushing.
