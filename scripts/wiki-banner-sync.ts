/**
 * wiki-banner-sync.ts — keeps gacha banner membership in step with the mirrored
 * wiki (the `wiki-data` branch), additively.
 *
 * Each wiki gacha page ("X (Gacha Event)", "... Capsules ...", "<Event>/Event Gacha")
 * lists the units it features in {{GachaDescription|A|B|...}} and its shared pool in
 * {{GachaList|...}}. Ryan's rule (2026-12-30): a unit a gacha's page lists is in that
 * banner. Pool units count too, except base filler (in the pool of many pages) and
 * base Rare/Super Rare units, which are never tagged into special gachas.
 *
 * Page -> label: PAGE_LABELS for names that differ, else our existing label with the
 * same core name, else the home set two-thirds of the listed units share.
 *
 * ADDITIVE: the wiki shows a banner's CURRENT lineup (RoyalFest lesson, 2026-10-20), so a
 * unit absent from the page may simply have rotated out. Its tag is kept and recorded in
 * pastBanners ("Previously in" on the site). Best of the Best / NEO are the exception:
 * exact membership (syncRotatingBannersFromWiki). Capped per run.
 */
import { existsSync, readdirSync, readFileSync } from "fs";
import { join } from "path";
import { norm, readUnitPages } from "./wiki-unit-sync.ts";

const MAX_ADDS = Number(process.env.WIKI_BANNER_MAX_ADDS ?? 80); // raised only for one-off backfills
const BASE_POOL = "Rare Cat Capsule";
// Cross-cutting seasonal/compilation banners with their OWN dedicated, allowlist-based rules in
// sync-bcdata.ts. They must never be learned as a page's label: units already carrying one of
// these tags made "Super Fest" win the vote for Best of the Best / Good Riddance / BusterFest
// pages and the first run tagged 38 units wrongly (2026-11-17).
const DEDICATED_BANNERS = new Set([BASE_POOL, "Super Fest", "Uber Fest", "Epic Fest", "RoyalFest", "Dynasty Fest", "NEO Best of the Best", "Best of the Best", "Superfest"]);

/**
 * A gacha page describing a CURRENT banner lineup. Excludes the wiki's sub-pages:
 * "..._3DS_Version" (the old 3DS game's lineups), "(Removed_Gacha_Event)" and
 * dated/anniversary variants like "..._10_Year_Special" (historical lineups). The
 * 3DS pages list Nekoluga in The Dynamites, Sengoku Wargods, Ultra Souls, Dragon
 * Emperors and Galaxy Gals, and the first version of this step tagged him into all
 * five (reported by shroomp, 2026-11-23).
 */
export function isCurrentGachaPage(f: string): boolean {
  if (!f.endsWith(".wikitext") || f.endsWith("_Gallery.wikitext")) return false;
  if (/3DS|Removed_Gacha_Event/i.test(f)) return false;
  if (/\((Gacha_Event|Event_Gacha)\)\.wikitext$/.test(f)) return true; // "X (Gacha Event)" / "X (Event Gacha)"
  if (/_Event_Gacha\.wikitext$/.test(f)) return true; // "<Collab> Collaboration Event/Event Gacha"
  return /Capsules/.test(f) && !/\)_/.test(f); // "... Capsules" pages, but not "(...)_<variant>" sub-pages
}

function exclusiveNames(text: string): string[] {
  return templateNames(text, "GachaDescription");
}

function templateNames(text: string, template: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(new RegExp(`\\{\\{${template}\\|([^}]*)\\}\\}`, "g"))) {
    for (const part of m[1].split("|")) {
      const n = part.trim();
      if (n && !n.includes("=")) out.push(n);
    }
  }
  return out;
}

/*
 * Ryan's rule (2026-12-30): if a gacha's wiki page lists a unit, the unit is in that
 * banner. The page is the source of truth for ADDING a tag; a tag the page no longer
 * lists is kept (the unit was in an earlier run) and recorded in pastBanners so How to
 * Obtain can say "Previously in" (see syncPastBannersFromWiki below).
 *
 * Pages whose name differs from our label, or several pages feeding one label. Dynasty
 * Fest (Emperor Cat + seasonal units) and RoyalFest (Princess Cat + rotating selection +
 * Legend Rares) are separate gachas; until 2026-12-30 we filed both under "RoyalFest".
 */
export const PAGE_LABELS: Record<string, string> = {
  "SUPERFEST_(Gacha_Event)": "Super Fest",
  "UBERFEST_(Gacha_Event)": "Uber Fest",
  "EPICFEST_(Gacha_Event)": "Epic Fest",
  "Dynasty_Fest_(Gacha_Event)": "Dynasty Fest",
  "RoyalFest_(Gacha_Event)": "RoyalFest",
  "The_Almighties_The_Majestic_Zeus_(Gacha_Event)": "The Almighties",
  "BUSTERFEST_(Gacha_Event)": "Buster Fest",
  "River_City_Clash_Capsules": "River City Clash Capsules",
  "River_City_Clash_Capsules_Red_Team": "River City Clash Capsules",
  "River_City_Clash_Capsules_White_Team": "River City Clash Capsules",
  "River_City_Clash_Capsules_Dark_Team": "River City Clash Capsules",
};
// A unit in the {{GachaList}} (shared pool) of more pages than this is base filler (the
// Ototo Corps engineers are in 11), not something that banner features.
const LIST_FILLER_PAGES = 6;

type ResolvedPage = { file: string; label: string; rotating: boolean; desc: any[]; list: any[]; names: Set<string> };

/**
 * Every current gacha page whose exclusive list resolves to our units, with the label it
 * maps to: PAGE_LABELS, the rotating Best of the Best pages, an existing label with the
 * same core name (ignoring "Capsules"/"Gacha"/"Event"/case), or else the home set that
 * two-thirds of its listed units share. Pages that resolve to none of those (one-off New
 * Year / Selection / Clearance events) are skipped on purpose (Ryan, 2026-12-30).
 */
export function resolveGachaPages(pagesDir: string, units: any[]): ResolvedPage[] {
  const byName = new Map<string, any[]>();
  for (const u of units) byName.set(norm(u.name), [...(byName.get(norm(u.name)) ?? []), u]);
  const resolve = (names: string[]) => names.map((n) => byName.get(norm(n))).filter((c) => c?.length === 1).map((c) => c![0]);
  const labelByCore = new Map<string, string>();
  for (const l of [...Object.values(PAGE_LABELS), ...units.flatMap((u) => [u.setName, ...(u.banners ?? [])])]) {
    if (l && !labelByCore.has(coreLabel(l))) labelByCore.set(coreLabel(l), l);
  }
  const rotatingByFile = new Map(Object.entries(ROTATING_BANNER_PAGES).map(([l, f]) => [f.replace(/\.wikitext$/, ""), l]));
  const out: ResolvedPage[] = [];
  // Collab rare-capsule lineups live on "<Collab> Collaboration Event/Gacha Drop" pages
  // (the "/Event Gacha" page is only the event-capsule half), so read those too here.
  const isPage = (f: string) => isCurrentGachaPage(f) || /Collaboration_Event(_[A-Za-z0-9]+)*_Gacha_Drop\.wikitext$/.test(f);
  for (const f of readdirSync(pagesDir).filter(isPage).sort()) {
    const text = readFileSync(join(pagesDir, f), "utf8");
    const desc = resolve(exclusiveNames(text));
    if (!desc.length) continue;
    const listNames = templateNames(text, "GachaList");
    const list = resolve(listNames);
    const page = f.replace(/\.wikitext$/, "");
    const rot = rotatingByFile.get(page);
    let label = rot ?? PAGE_LABELS[page] ?? labelByCore.get(coreLabel(page.replace(/_/g, " "))) ?? null;
    if (!label) {
      // Vote on each unit's HOME set (setName) only, never on banners[] — banners[] is full
      // of cross-cutting tags that say nothing about which event this page is. Two-thirds,
      // not half, so a compilation page can't lend one set's label to unrelated units.
      const votes = new Map<string, number>();
      for (const u of desc) if (u.setName && !DEDICATED_BANNERS.has(u.setName)) votes.set(u.setName, (votes.get(u.setName) ?? 0) + 1);
      const ranked = [...votes.entries()].sort((a, b) => b[1] - a[1]);
      if (ranked.length && ranked[0][1] >= Math.max(3, Math.ceil((desc.length * 2) / 3)) && !(ranked[1] && ranked[1][1] === ranked[0][1])) label = ranked[0][0];
    }
    if (!label) continue;
    // Every name the page lists, normalized: membership checks by name stay right even when
    // two of our units share a normalized name ("Shinji Cat" / "Shinji & Cat").
    const names = new Set([...exclusiveNames(text), ...listNames].map(norm));
    out.push({ file: page, label, rotating: !!rot, desc, list, names });
  }
  return out;
}

const isBasePool = (u: any) => (u.category === "RARE" || u.category === "SUPER_RARE") && (u.setName == null || u.setName === BASE_POOL);

export async function syncGachaBannersFromWikiMirror(prisma: any, mirrorDir: string | undefined): Promise<number> {
  const pagesDir = mirrorDir ? join(mirrorDir, "pages") : "";
  if (!mirrorDir || !existsSync(pagesDir)) {
    console.log("  ℹ No wiki mirror available — skipping wiki-driven banner membership");
    return 0;
  }
  const units: any[] = await prisma.unit.findMany({
    select: { unitNumber: true, name: true, category: true, setName: true, banners: true, excludeFromCollection: true },
  });
  const pages = resolveGachaPages(pagesDir, units);
  const listCount = new Map<number, number>();
  for (const p of pages) for (const n of new Set(p.list.map((u) => u.unitNumber))) listCount.set(n, (listCount.get(n) ?? 0) + 1);

  const pending = new Map<number, Set<string>>(); // unitNumber -> labels to add
  const detail: string[] = [];
  for (const p of pages) {
    if (p.rotating) continue; // exact membership, handled by syncRotatingBannersFromWiki
    const featured = p.list.filter((u) => (listCount.get(u.unitNumber) ?? 0) <= LIST_FILLER_PAGES);
    for (const u of new Set([...p.desc, ...featured])) {
      if (u.excludeFromCollection || isBasePool(u)) continue;
      if ((u.banners ?? []).includes(p.label) || pending.get(u.unitNumber)?.has(p.label)) continue;
      if (!pending.has(u.unitNumber)) pending.set(u.unitNumber, new Set());
      pending.get(u.unitNumber)!.add(p.label);
      detail.push(`#${u.unitNumber} ${u.name} + "${p.label}" (${p.file})`);
    }
  }
  console.log(`  Wiki gacha pages matched to a banner: ${pages.length}`);

  if (pending.size > MAX_ADDS) {
    console.log(`  ⚠ ${pending.size} wiki-driven banner additions (> ${MAX_ADDS}) — applying none; inspect the wiki mirror/parser`);
    return 0;
  }
  const byNum = new Map<number, any>(units.map((u) => [u.unitNumber, u]));
  for (const [num, labels] of pending) {
    const u = byNum.get(num);
    await prisma.unit.update({
      where: { unitNumber: num },
      data: { banners: [...new Set([...(u.banners ?? []), ...labels])], ...(u.setName ? {} : { setName: [...labels][0] }) },
    });
  }
  for (const d of detail.slice(0, 60)) console.log(`  ✓ Banner added (its wiki gacha page lists it): ${d}`);
  console.log(`  Wiki-driven banner membership: ${pending.size} unit(s) updated`);
  return pending.size;
}

/** Unit numbers a label's current wiki gacha page(s) list (exclusive list + shared pool). */
export function wikiBannerRoster(mirrorDir: string | undefined, units: any[], label: string): Set<number> | null {
  const pagesDir = mirrorDir ? join(mirrorDir, "pages") : "";
  if (!mirrorDir || !existsSync(pagesDir)) return null;
  const pages = resolveGachaPages(pagesDir, units).filter((p) => p.label === label);
  if (!pages.length) return null;
  return new Set(pages.flatMap((p) => [...p.desc, ...p.list].map((u) => u.unitNumber)));
}

/**
 * pastBanners: the banner tags a unit keeps from an earlier run that the banner's current
 * wiki page no longer lists (Coin Cat: Nyanko Rangers). Shown as "Previously in" under
 * How to Obtain. Only for gacha-obtained units (Rare/Event Capsule) and labels with a
 * current page that resolves to 3+ units. Super Fest is skipped: its page lists the
 * regular sets through templates this parser doesn't expand. Recomputed every sync.
 */
export async function syncPastBannersFromWiki(prisma: any, mirrorDir: string | undefined): Promise<number> {
  const pagesDir = mirrorDir ? join(mirrorDir, "pages") : "";
  if (!mirrorDir || !existsSync(pagesDir)) return 0;
  const units: any[] = await prisma.unit.findMany({
    select: { unitNumber: true, name: true, category: true, source: true, setName: true, banners: true, pastBanners: true, excludeFromCollection: true },
  });
  const roster = new Map<string, Set<string>>(); // label -> normalized names its pages list
  for (const p of resolveGachaPages(pagesDir, units)) {
    const s = roster.get(p.label) ?? new Set<string>();
    for (const n of p.names) s.add(n);
    roster.set(p.label, s);
  }
  roster.delete("Super Fest");
  roster.delete(BASE_POOL);
  for (const [l, s] of roster) if (s.size < 3) roster.delete(l);

  const changes: Array<[any, string[]]> = [];
  for (const u of units) {
    const eligible = !u.excludeFromCollection && (u.source === "RARE_CAPSULE" || u.source === "EVENT_CAPSULE");
    const past = eligible ? (u.banners ?? []).filter((b: string) => roster.has(b) && !roster.get(b)!.has(norm(u.name))) : [];
    const cur: string[] = u.pastBanners ?? [];
    if (past.length !== cur.length || past.some((b: string) => !cur.includes(b))) changes.push([u, past]);
  }
  if (changes.length > 150) {
    console.log(`  ⚠ ${changes.length} past-lineup changes (> 150) — applying none; check the wiki mirror/parser`);
    return 0;
  }
  for (const [u, past] of changes) {
    await prisma.unit.update({ where: { unitNumber: u.unitNumber }, data: { pastBanners: past } });
    console.log(`  ✓ #${u.unitNumber} ${u.name}: past lineups = [${past.join(", ")}]`);
  }
  const total = units.filter((u) => (u.pastBanners ?? []).length).length;
  console.log(`  Past-lineup tags: ${changes.length} unit(s) changed (wiki pages for ${roster.size} banners)`);
  void total;
  return changes.length;
}

/* ── Pass 2: a unit's own page and a gacha's roster agree ──────────────────────────────
 * Ryan's rule (2026-11-17): follow the wiki where it agrees with itself in 2+ places. If a
 * unit's page links a gacha ("[[X (Event Gacha)]]", "[[X (Gacha Event)]]", "...Capsules")
 * AND that gacha's page lists the unit in its exclusive roster, the unit gets that banner
 * tag. Catches small banners pass 1 can't learn a label for (e.g. Nyanko Rangers: 1 tagged
 * unit, while Coin Cat and Mr. Ninja's own pages both say they drop from it).
 * Label: our existing label with the same core name, else a wiki-name alias, else the wiki
 * event name. Additive only; dedicated-rule banners and base-pool units skipped; capped.
 */
const WIKI_LABEL_ALIASES: Record<string, string> = {
  "The Almighties The Majestic Zeus": "The Almighties",
};
const coreLabel = (x: string) =>
  norm(x.replace(/\((Event Gacha|Gacha Event|Removed Gacha Event)\)/gi, "").replace(/\b(Capsules?|Gacha|Event|The)\b/gi, ""));

export async function syncBannersFromPageRosterAgreement(prisma: any, mirrorDir: string | undefined): Promise<number> {
  const pagesDir = mirrorDir ? join(mirrorDir, "pages") : "";
  if (!mirrorDir || !existsSync(pagesDir)) return 0;
  const units: any[] = await prisma.unit.findMany({
    select: { unitNumber: true, name: true, category: true, setName: true, banners: true, excludeFromCollection: true },
  });
  const dedicatedCores = new Set([...DEDICATED_BANNERS].map(coreLabel));
  const labels = new Set<string>(units.flatMap((u) => u.banners ?? []));
  const labelByCore = new Map<string, string>([...labels].map((l) => [coreLabel(l), l]));
  const roster = new Map<string, Set<string>>();
  for (const f of readdirSync(pagesDir)) {
    if (!isCurrentGachaPage(f)) continue;
    roster.set(f.replace(/\.wikitext$/, "").replace(/_/g, " "), new Set(exclusiveNames(readFileSync(join(pagesDir, f), "utf8")).map(norm)));
  }
  const byNum = new Map<number, any>(units.map((u) => [u.unitNumber, u]));
  const pending = new Map<number, Set<string>>();
  const log: string[] = [];
  for (const p of readUnitPages(pagesDir)) {
    if (p.regional) continue;
    const u = byNum.get(p.id);
    if (!u || u.excludeFromCollection || norm(u.name) !== norm(p.names[0])) continue;
    if ((u.category === "RARE" || u.category === "SUPER_RARE") && u.setName === BASE_POOL) continue;
    const links = [...p.head.matchAll(/\[\[([^\]|#]+?)(?:\|[^\]]*)?\]\]/g)].map((m) => m[1].trim()).filter((l) => /\((Event Gacha|Gacha Event)\)|Capsules/i.test(l));
    for (const l of links) {
      if (!roster.get(l)?.has(norm(u.name))) continue;
      const wikiName = l.replace(/\s*\((Event Gacha|Gacha Event)\)\s*$/i, "");
      const label = WIKI_LABEL_ALIASES[wikiName] ?? labelByCore.get(coreLabel(l)) ?? wikiName;
      // Compare by core name too: the wiki's "UBERFEST" is our dedicated "Uber Fest".
      if (DEDICATED_BANNERS.has(label) || dedicatedCores.has(coreLabel(label)) || (u.banners ?? []).includes(label)) continue;
      if (!pending.has(u.unitNumber)) pending.set(u.unitNumber, new Set());
      pending.get(u.unitNumber)!.add(label);
      log.push(`#${u.unitNumber} ${u.name} + "${label}" (its page links [[${l}]], which lists it)`);
    }
  }
  if (pending.size > MAX_ADDS) {
    console.log(`  ⚠ ${pending.size} page+roster banner additions (> ${MAX_ADDS}) — applying none`);
    return 0;
  }
  for (const [n, add] of pending) {
    const u = byNum.get(n);
    await prisma.unit.update({ where: { unitNumber: n }, data: { banners: [...new Set([...(u.banners ?? []), ...add])] } });
  }
  for (const l of log) console.log(`  ✓ Banner added (page + roster agree): ${l}`);
  console.log(`  Page+roster banner agreement: ${pending.size} unit(s) updated`);
  return pending.size;
}

/* ── Rotating banners: exact membership from the wiki's current-lineup page ───────────────
 * Best of the Best and NEO Best of the Best change lineup with game updates (16.0, EN
 * 2026-12-08, swapped 12 units out and 12 in for each), and the wiki page for each shows
 * the most recent lineup. Everything else in the sync only ADDS banner tags, so the
 * rotation never removed anyone and the site kept showing the old lineups. For these two
 * labels the wiki page is authoritative: units listed get the tag, units not listed lose
 * it — except a unit whose HOME set (setName) is that banner (e.g. Eternis the Voyager,
 * Good-Luck Ebisu), which keeps it so it isn't left with no banner at all.
 * Only applied when the page parses cleanly (>= 8 names, >= 90% matched to units).
 * Returns the labels it handled, so the GatyaDataSet drift report can skip them.
 */
export const ROTATING_BANNER_PAGES: Record<string, string> = {
  "Best of the Best": "Best_of_the_Best_(Gacha_Event).wikitext",
  "NEO Best of the Best": "NEO_Best_of_the_Best_(Gacha_Event).wikitext",
};
const MAX_ROTATION_CHANGES = 60;

export async function syncRotatingBannersFromWiki(prisma: any, mirrorDir: string | undefined): Promise<Set<string>> {
  const handled = new Set<string>();
  const pagesDir = mirrorDir ? join(mirrorDir, "pages") : "";
  if (!mirrorDir || !existsSync(pagesDir)) return handled;
  const units: any[] = await prisma.unit.findMany({
    select: { unitNumber: true, name: true, setName: true, banners: true, excludeFromCollection: true },
  });
  const byName = new Map<string, any[]>();
  for (const u of units) byName.set(norm(u.name), [...(byName.get(norm(u.name)) ?? []), u]);
  const byNum = new Map<number, any>(units.map((u) => [u.unitNumber, u]));
  const banners = new Map<number, Set<string>>(units.map((u) => [u.unitNumber, new Set<string>(u.banners ?? [])]));
  const changed = new Set<number>();
  const log: string[] = [];

  for (const [label, file] of Object.entries(ROTATING_BANNER_PAGES)) {
    const f = join(pagesDir, file);
    if (!existsSync(f)) { console.log(`  ℹ ${label}: wiki page not in mirror — leaving as is`); continue; }
    const names = [...new Set(exclusiveNames(readFileSync(f, "utf8")))];
    const resolved = names.map((n) => byName.get(norm(n))).filter((c) => c?.length === 1).map((c) => c![0]);
    if (names.length < 8 || resolved.length / names.length < 0.9) {
      console.log(`  ℹ ${label}: wiki lineup didn't parse cleanly (${resolved.length}/${names.length} names matched) — leaving as is`);
      continue;
    }
    const wanted = new Set(resolved.filter((u) => !u.excludeFromCollection).map((u) => u.unitNumber));
    const added: string[] = [];
    const removed: string[] = [];
    for (const u of units) {
      const set = banners.get(u.unitNumber)!;
      const has = set.has(label);
      if (wanted.has(u.unitNumber) && !has) { set.add(label); changed.add(u.unitNumber); added.push(u.name); }
      if (!wanted.has(u.unitNumber) && has && u.setName !== label) { set.delete(label); changed.add(u.unitNumber); removed.push(u.name); }
    }
    handled.add(label);
    if (added.length || removed.length) {
      log.push(`  ✓ ${label} now matches the wiki's current lineup (${wanted.size} units): +${added.length} [${added.join(", ")}] −${removed.length} [${removed.join(", ")}]`);
    } else {
      log.push(`  ${label}: matches the wiki's current lineup (${wanted.size} units)`);
    }
  }
  if (changed.size > MAX_ROTATION_CHANGES) {
    console.log(`  ⚠ ${changed.size} rotating-banner changes (> ${MAX_ROTATION_CHANGES}) — applying none; check the wiki pages/parser`);
    return new Set();
  }
  for (const n of changed) {
    await prisma.unit.update({ where: { unitNumber: n }, data: { banners: [...banners.get(n)!] } });
  }
  for (const l of log) console.log(l);
  void byNum;
  return handled;
}
