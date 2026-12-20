// Trophy ceremony rules (redesign-game-ui D18): one pure function, so every client shows the same
// awards for the same results. At most 3 per round, praise before teasing, at most one teasing award
// per player, ties to the earliest-joined player, none for restricted spectators or forfeits, none
// at all after a cold abort. Awards whose inputs are missing or marked partial are not given.
import type { Results, ResultEntry } from "./state";

export type AwardId = "cheeseTycoon" | "untouchables" | "beltStaysHome" | "slipperMaster" | "firstInNet" | "retiredCat" | "uselessGhost" | "butterfingers";

export interface Award {
  id: AwardId;
  tone: "praise" | "tease";
  /** Players the award goes to (several only for «Неуловимые»). */
  ids: string[];
  /** A number for the reason line: deliveries, seconds, pranks, swings. */
  value?: number;
}

type Entry = ResultEntry;
type Res = Results;

export const AWARD_RULES = {
  max: 3,
  retiredCatMinMs: 60_000,
  uselessGhostMinMs: 45_000,
  slipperMinMs: 20_000,
  butterfingersMinSwings: 5,
  butterfingersMaxHitRate: 0.3,
} as const;

/** `order`: player ids in join order, for ties. */
export function awardsFor(results: Res, order: string[]): Award[] {
  if (results.outcome === "cold") return [];
  const rank = (id: string) => {
    const i = order.indexOf(id);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const byJoin = (a: Entry, b: Entry) => rank(a.id) - rank(b.id);
  const eligible = results.entries.filter((e) => e.role !== "spectator" && e.status !== "forfeited");
  const hiders = eligible.filter((e) => e.role === "hider");
  const seeker = eligible.find((e) => e.role === "seeker");
  const stats = !results.statsPartial;
  const praise: Award[] = [];
  const tease: Award[] = [];
  const best = (list: Entry[], score: (e: Entry) => number) => [...list].sort((a, b) => score(b) - score(a) || byJoin(a, b))[0];

  const tycoon = best(hiders, (e) => e.cheese);
  if (tycoon && tycoon.cheese >= 1) praise.push({ id: "cheeseTycoon", tone: "praise", ids: [tycoon.id], value: tycoon.cheese });
  if (results.outcome === "hiders" || results.outcome === "cheese") {
    const free = hiders.filter((e) => e.status === "in").sort(byJoin);
    if (free.length) praise.push({ id: "untouchables", tone: "praise", ids: free.map((e) => e.id) });
  }
  if (results.outcome === "seeker" && seeker) praise.push({ id: "beltStaysHome", tone: "praise", ids: [seeker.id] });
  if (stats) {
    const slipper = best(hiders.filter((e) => e.stats?.disguisedMs !== undefined), (e) => e.stats!.disguisedMs!);
    if (slipper && slipper.stats!.disguisedMs! >= AWARD_RULES.slipperMinMs) praise.push({ id: "slipperMaster", tone: "praise", ids: [slipper.id], value: Math.round(slipper.stats!.disguisedMs! / 1000) });
  }

  const caught = hiders.filter((e) => e.status === "caught" && typeof e.at === "number");
  const first = [...caught].sort((a, b) => a.at! - b.at! || byJoin(a, b))[0];
  if (first) tease.push({ id: "firstInNet", tone: "tease", ids: [first.id], value: first.at! });
  if (seeker && results.elapsedMs !== undefined && results.elapsedMs >= AWARD_RULES.retiredCatMinMs && caught.length === 0) tease.push({ id: "retiredCat", tone: "tease", ids: [seeker.id] });
  if (stats) {
    const ghosts = caught.filter((e) => e.ghostMs !== undefined && e.ghostMs >= AWARD_RULES.uselessGhostMinMs && e.stats?.pranks === 0).sort(byJoin);
    if (ghosts[0]) tease.push({ id: "uselessGhost", tone: "tease", ids: [ghosts[0].id], value: Math.round(ghosts[0].ghostMs! / 1000) });
    const s = seeker?.stats;
    if (seeker && s?.swings !== undefined && s.hits !== undefined && s.swings >= AWARD_RULES.butterfingersMinSwings && s.hits / s.swings < AWARD_RULES.butterfingersMaxHitRate) tease.push({ id: "butterfingers", tone: "tease", ids: [seeker.id], value: s.swings });
  }

  const out: Award[] = [];
  const teased = new Set<string>();
  for (const a of praise) if (out.length < AWARD_RULES.max) out.push(a);
  for (const a of tease) {
    if (out.length >= AWARD_RULES.max) break;
    if (a.ids.some((id) => teased.has(id))) continue;
    out.push(a);
    a.ids.forEach((id) => teased.add(id));
  }
  return out;
}
