import { getServerSession } from "next-auth/next";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth-options";
import { prisma } from "@/lib/prisma";

// Units are seeded via Prisma migration 20260303000001_seed_units.
// No runtime seeding needed.

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const viewerId = session.user.id as string;

    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category") ?? undefined; // NORMAL | SPECIAL | …
    const hideCollab = searchParams.get("hideCollab") === "true";
    // "Show only collabs, no specific set picked yet" — the frontend's
    // synthetic "Collabs" option in the Sets dropdown. Previously this sent
    // source=EVENT_CAPSULE instead, which was wrong in both directions: many
    // real collabs (Kaoru Cat via STAMP_REWARD, God via DAILY_LOGIN, etc.)
    // don't have source=EVENT_CAPSULE, and many non-collab seasonal capsule
    // units (Lunar New Year, Summer Break Capsules, etc.) DO — so "All
    // Collabs" was showing a mix of wrong units. Filtering on the actual
    // isCollab field directly is what the UI has always meant by "collab".
    const onlyCollab = searchParams.get("onlyCollab") === "true";
    const source = searchParams.get("source") ?? undefined;
    const setName = searchParams.get("setName") ?? undefined;
    // all=1: the whole collectible catalog (incl. UNOBTAINABLE, with banners) so the
    // Units page can load once and filter in the browser, instead of re-running
    // this route (~7 queries) on every tab/filter click (2026-11-18 CPU work).
    // The client reproduces the filter rules below exactly (see UnitsClient's
    // applyCatalogFilters).
    const all = searchParams.get("all") === "1";

    // Optional: view another user's units (read-only)
    const targetUserId = searchParams.get("userId") ?? undefined;
    let progressUserId = viewerId;

    if (targetUserId && targetUserId !== viewerId) {
      // Admins bypass friendship and privacy checks
      const viewer = await prisma.user.findUnique({
        where: { id: viewerId },
        select: { role: true },
      });
      const isAdmin = viewer?.role === "ADMIN";

      if (!isAdmin) {
        // Verify friendship
        const friendship = await prisma.friendship.findFirst({
          where: {
            status: "ACCEPTED",
            OR: [
              { requesterId: viewerId, addresseeId: targetUserId },
              { requesterId: targetUserId, addresseeId: viewerId },
            ],
          },
          select: { id: true },
        });
        if (!friendship) {
          return NextResponse.json({ error: "Not friends" }, { status: 403 });
        }

        // Check privacy
        const targetUser = await prisma.user.findUnique({
          where: { id: targetUserId },
          select: { privacy: { select: { progressVisibility: true } } },
        });
        if (targetUser?.privacy?.progressVisibility === "PRIVATE") {
          return NextResponse.json({ error: "Progress is private" }, { status: 403 });
        }
      }

      progressUserId = targetUserId;
    }

    // Build where clause — no pagination, load all units for the current view
    const where: Record<string, unknown> = {
      // "Spirit of X" summoned-ability entries and any other future
      // non-collectible entries — never part of the tracked collection,
      // regardless of any other filter selected.
      excludeFromCollection: false,
    };
    if (category && !all) where.category = category;
    if (!all) {
      if (hideCollab) where.isCollab = false;
      else if (onlyCollab) where.isCollab = true;
    }
    const unitSelect = {
      id: true,
      unitNumber: true,
      name: true,
      evolvedName: true,
      trueName: true,
      ultraName: true,
      category: true,
      formCount: true,
      sortOrder: true,
      catGuideOrder: true,
      isCollab: true,
      source: true,
      setName: true,
      banners: true,
      pastBanners: true,
      evolutionData: true,
    };

    if (all) {
      // no source/set filtering in catalog mode
    } else if (source) {
      where.source = source;
    } else {
      // Hide unobtainable units by default, even when browsing a specific
      // set — a real gacha banner (e.g. "Epic Fest") can genuinely contain
      // a unit that's flagged source=UNOBTAINABLE (Cheetah Cat #673: "the
      // worst cat in the game", confirmed via wiki 2026-07-13), and it
      // shouldn't show up there since it's not actually obtainable from
      // that banner in practice. Reported by Setredid/Geck on Discord
      // 2026-07-17. The one legitimate exception — sets that are entirely
      // made of discontinued serial-code/promo units (e.g. "Battle Cats
      // Gashapon" — Toy Machine Cat; "Nyanko Daisensou Lottery Double
      // Chance Campaign" — Masked Cat; both source=UNOBTAINABLE by design,
      // see migration 20260712000012) — is handled by the fallback query
      // below rather than by bypassing this filter up front, so a mixed
      // set never leaks its unobtainable stragglers.
      // Use OR to include units with NULL source (e.g. Li'l cats)
      where.OR = [
        { source: null },
        { source: { not: "UNOBTAINABLE" } },
      ];
    }
    if (setName && !all) where.banners = { has: setName };

    // @ts-ignore
    let allUnits: any[] = await (prisma as any).unit.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }],
      select: unitSelect,
    });

    // A specific set was picked, no explicit source filter was requested,
    // and hiding UNOBTAINABLE units left it with nothing at all — this can
    // only happen for the small number of real sets made entirely of
    // otherwise-unobtainable units, so fall back to showing them (see
    // comment above). Any set with at least one real obtainable member
    // (like "Epic Fest") already returned those from the query above and
    // never reaches this fallback.
    if (!all && setName && !source && allUnits.length === 0) {
      const { OR: _hideUnobtainable, ...whereWithoutHideFilter } = where;
      // @ts-ignore
      allUnits = await (prisma as any).unit.findMany({
        where: whereWithoutHideFilter,
        orderBy: [{ sortOrder: "asc" }],
        select: unitSelect,
      });
    }

    // Filter out placeholder/test units from BCData that have no real names.
    // These have names like "817-1", "733_1", "801-1" (unit number + form index).
    // Real unit names always contain at least one letter character.
    const PLACEHOLDER_RE = /^[\d_\-.\s]+$/;
    const units = allUnits.filter((u: any) => !PLACEHOLDER_RE.test(u.name));

    // Fetch progress for the target user on these specific units in one query
    const unitIds = units.map((u: any) => u.id);
    // @ts-ignore
    const progressRows: any[] = await (prisma as any).userUnitProgress.findMany({
      where: { userId: progressUserId, unitId: { in: unitIds } },
      select: { unitId: true, formLevel: true },
    });

    const progressMap = new Map<string, number>(
      progressRows.map((p: any) => [p.unitId, p.formLevel])
    );

    const result = units.map((u: any) => ({
      id: u.id,
      unitNumber: u.unitNumber,
      name: u.name,
      evolvedName: u.evolvedName ?? null,
      trueName: u.trueName ?? null,
      ultraName: u.ultraName ?? null,
      category: u.category,
      formCount: u.formCount,
      sortOrder: u.sortOrder,
      catGuideOrder: u.catGuideOrder ?? null,
      isCollab: u.isCollab,
      source: u.source,
      setName: u.setName,
      banners: u.banners ?? [],
      pastBanners: u.pastBanners ?? [],
      evolutionData: u.evolutionData ?? null,
      formLevel: progressMap.get(u.id) ?? 0,
    }));

    // Also return distinct sources and sets for filter dropdowns
    // @ts-ignore
    const allSources: any[] = await (prisma as any).$queryRaw`
      SELECT DISTINCT "source" FROM "Unit" WHERE "source" IS NOT NULL AND "excludeFromCollection" = false ORDER BY "source"
    `;
    // Get regular (non-collab) and collab banner names as two separate
    // queries, split by the unit's actual isCollab field — NOT by guessing
    // from the setName text itself (a previous version checked
    // name.endsWith(" Collaboration"), which was wrong in both directions:
    // real collabs like "Baki Hanma Capsules" and "Rurouni Kenshin Gacha"
    // don't end that way and were missing from the collab dropdown, while
    // a banner shared by both a collab and non-collab unit could land in
    // the wrong bucket entirely regardless of its actual classification).
    // @ts-ignore
    const regularSetRows: any[] = await (prisma as any).$queryRaw`
      SELECT DISTINCT unnest("banners") AS "setName" FROM "Unit" WHERE "isCollab" = false AND "excludeFromCollection" = false ORDER BY "setName"
    `;
    // @ts-ignore
    const collabSetRows: any[] = await (prisma as any).$queryRaw`
      SELECT DISTINCT unnest("banners") AS "setName" FROM "Unit" WHERE "isCollab" = true AND "excludeFromCollection" = false ORDER BY "setName"
    `;
    const sets: string[] = regularSetRows.map((r: any) => r.setName as string);
    const collabSets: string[] = collabSetRows.map((r: any) => r.setName as string);

    // @ts-ignore – AppMeta added in new migration
    const versionMeta = await (prisma as any).appMeta.findUnique({
      where: { key: "bcDataVersion" },
      select: { value: true },
    });

    return NextResponse.json({
      units: result,
      total: result.length,
      sources: allSources.map((r: any) => r.source),
      sets,
      collabSets,
      bcDataVersion: versionMeta?.value ?? null,
    });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
