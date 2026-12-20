// `npm run layout:audit`: re-checks every hiding spot of the planning layout
// (`openspec/changes/redesign-house-level/layout/level-layout.json`) with the standing bodies of
// `remove-crouch` (mouse 0.36 m, seeker 1.0 m with the net origin at 0.70 m), before the zones are
// ported (redesign-house-level task 2.1). It uses the shared compiler, free space, physics and net
// sweep, one floor at a time:
// - fit: a 0.36 m mouse stands at the spot;
// - catch: the exact hide position and every mouse free-space sample at the spot's height within
//   0.6 m of it (the whole space under or inside the cover, for under and inside spots) is caught by
//   the net from a place the seeker reaches from the floor by walking and hops of at most 0.5 m;
// - moves: every move into or out of a hide spot is walked by the mouse (the layout's crouch
//   moves become walks).
// Stairs are not compiled yet (task 2.2), so stair footprints are flat floor here; the attic roof
// is added as 0.1 m bands. Writes `layout/standing-audit.md` and exits 1 when a spot fails.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BODY } from "../src/shared/constants";
import { capsuleSamples, sweep } from "../src/shared/los";
import type { Box, Vec3 } from "../src/shared/map";
import { Broadphase } from "../src/shared/level/broadphase";
import { compileLevel } from "../src/shared/level/compile";
import { adjacency, freeSpace, reachable, standsAt } from "../src/shared/level/freespace";
import { MOUSE_REACH, SEEKER_HOP } from "../src/shared/level/validate";
import { runMove } from "../src/shared/level/walk";
import type { LevelDef, SpotDef } from "../src/shared/level/types";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIR = "openspec/changes/redesign-house-level/layout/";

interface Layout extends Omit<LevelDef, "props"> {
  props: unknown[];
}

export interface SpotAudit {
  id: string;
  floor: string;
  label: string;
  fits: boolean;
  samples: number;
  uncaught: number;
  example?: Vec3;
  badMoves: string[];
}

/** The attic roof as boxes in 0.1 m bands across z (the compiler builds it in task 2.2). */
function roofBoxes(layout: Layout, floorId: string): Box[] {
  const f = layout.floors.find((x) => x.id === floorId);
  if (!f?.roof) return [];
  const zones = layout.zones.filter((z) => z.floor === floorId);
  const x0 = Math.min(...zones.map((z) => z.rect[0]));
  const x1 = Math.max(...zones.map((z) => z.rect[2]));
  const { ridgeZ, ridgeH, eaveH, eaveZ } = f.roof;
  const out: Box[] = [];
  for (let z = eaveZ[0]; z < eaveZ[1] - 1e-9; z += 0.1) {
    const zm = z + 0.05;
    const half = zm < ridgeZ ? ridgeZ - eaveZ[0] : eaveZ[1] - ridgeZ;
    const h = eaveH + (ridgeH - eaveH) * (1 - Math.abs(zm - ridgeZ) / half);
    // The lower edge of the band: the roof is at its lowest across the 0.1 m band.
    const hLow = Math.min(h, eaveH + (ridgeH - eaveH) * (1 - (Math.abs(zm - ridgeZ) + 0.05) / half));
    out.push({ tag: "ceiling", min: [x0, f.y + hLow, z], max: [x1, f.y + f.ceiling + 0.5, Math.min(z + 0.1, eaveZ[1])] });
  }
  return out;
}

/** Mouse positions anywhere on a floor that no standing seeker position catches (roof floors). */
export interface FloorAudit {
  floor: string;
  samples: number;
  uncaught: Vec3[];
}

/** `radius`: how far around a spot free-space samples are tested (0 = the exact hide position only). */
export function auditLayout(layout: Layout, fullFloors: string[] = [], floorsOut: FloorAudit[] = [], only: string[] = [], radius = 0.6): SpotAudit[] {
  const out: SpotAudit[] = [];
  for (const floor of layout.floors) {
    if (only.length && !only.includes(floor.id)) continue;
    const zones = layout.zones.filter((z) => z.floor === floor.id);
    const ids = new Set(zones.map((z) => z.id));
    const hides = layout.spots.filter((s) => s.kind === "hide" && ids.has(s.zone));
    if (!hides.length) continue;
    // All zones of the floor open (tier S opens "core"); every opening between them is open.
    const def: LevelDef = {
      id: `audit-${floor.id}`,
      version: 1,
      formatVersion: 1,
      floors: [floor],
      tiers: layout.tiers,
      zones: zones.map((z) => ({ ...z, tier: "core" })),
      instances: layout.instances.filter((i) => ids.has(i.zone)),
      openings: layout.openings.filter((o) => o.floor === floor.id).map((o) => ({ ...o, gate: undefined })),
      stairs: [],
      props: [],
      lamps: [],
      spots: [{ id: "audit-seeker", kind: "seekerSpawn", zone: zones[0]!.id, pos: [(zones[0]!.rect[0] + zones[0]!.rect[2]) / 2, floor.y, (zones[0]!.rect[1] + zones[0]!.rect[3]) / 2] }],
      nav: { nodes: [], moves: [] },
    };
    const base = compileLevel(def, "S");
    const boxes = [...base.boxes, ...roofBoxes(layout, floor.id)];
    const map = { ...base, boxes, grid: new Broadphase(boxes) };
    const mouse = freeSpace(map, BODY.hider, BODY.hider.height);
    // Seeker positions: only where the seeker can get, from the floor of this floor by walking and
    // hops of at most 0.5 m (the validator's seeker reach): a perch it cannot climb does not count.
    const seeker = freeSpace(map, BODY.seeker, BODY.seeker.height);
    const seekerAdj = adjacency(seeker, 0);
    const floorCells = seeker.cells.filter((c) => Math.abs(c.y - floor.y) < 1e-6).map((c) => c.id);
    const seekerReach = reachable(seeker, seekerAdj, floorCells, SEEKER_HOP);
    const seekerSamples = seeker.cells.filter((c) => seekerReach.has(c.id)).flatMap((c) => c.samples);
    const catches = (p: Vec3) =>
      seekerSamples.some((sp) => {
        if (sp[1] < p[1] - 1.0 || sp[1] > p[1] + BODY.hider.height + 0.2) return false;
        const dx = p[0] - sp[0];
        const dz = p[2] - sp[2];
        if (Math.hypot(dx, dz) > 2.1) return false;
        const yaw = Math.hypot(dx, dz) < 1e-6 ? 0 : Math.atan2(-dx, -dz);
        return sweep({ pos: sp, yaw, dims: BODY.seeker }, [{ id: "h", samples: capsuleSamples(p, BODY.hider.radius, BODY.hider.height, sp) }], map.grid).length > 0;
      });
    if (fullFloors.includes(floor.id)) {
      // Cell centres of the places a mouse reaches from the floor with the validator's generous
      // reach (rises of 1.0 m, gaps of 0.8 m); the full validator also tests corners and disguises.
      const mouseReach = reachable(mouse, adjacency(mouse, MOUSE_REACH.gap), mouse.cells.filter((c) => Math.abs(c.y - floor.y) < 1e-6).map((c) => c.id), MOUSE_REACH.rise);
      const centres = mouse.cells.filter((c) => mouseReach.has(c.id)).map((c) => c.samples[0]!);
      floorsOut.push({ floor: floor.id, samples: centres.length, uncaught: centres.filter((p) => !catches(p)) });
    }
    const instances = new Map(def.instances.map((i) => [i.id, i]));
    const nodes = new Map(layout.nav.nodes.map((n) => [n.id, n.pos]));
    for (const s of hides) {
      const fits = standsAt(map.boxes, BODY.hider, BODY.hider.height, s.pos[0], s.pos[2], s.pos[1]);
      // The space of the spot: samples at its height near it, or anywhere under its cover.
      const coverRects = (s.tags ?? []).some((t) => t === "under" || t === "inside") ? (s.cover ?? []).map((c) => instances.get(c)?.rect).filter((r): r is NonNullable<typeof r> => !!r) : [];
      const near = (p: Vec3) => Math.abs(p[1] - s.pos[1]) < 0.06 && (Math.hypot(p[0] - s.pos[0], p[2] - s.pos[2]) <= radius || (radius > 0 && coverRects.some((r) => p[0] >= r[0] && p[0] <= r[2] && p[2] >= r[1] && p[2] <= r[3])));
      // The exact hide position first, then the free-space samples around it.
      const samples = [...(fits ? [s.pos] : []), ...mouse.cells.flatMap((c) => c.samples).filter(near)];
      let uncaught = 0;
      let example: Vec3 | undefined;
      for (const p of samples) {
        if (!catches(p)) {
          uncaught++;
          example ??= p;
        }
      }
      const badMoves: string[] = [];
      const node = s.node ? nodes.get(s.node) : undefined;
      if (node) {
        for (const m of layout.nav.moves.filter((mm) => mm.to === s.node || mm.from === s.node)) {
          const a = nodes.get(m.from);
          const b = nodes.get(m.to);
          if (!a || !b || a[1] < floor.y - 0.5 || b[1] < floor.y - 0.5 || a[1] > floor.y + 2.5 || b[1] > floor.y + 2.5) continue;
          const move = m.move === ("crouch" as string) ? "walk" : m.move;
          if (!runMove(map, "mouse", a, b, { move, carrier: false }).ok) badMoves.push(`${m.move} ${m.from} -> ${m.to}`);
        }
      }
      out.push({ id: s.id, floor: floor.id, label: (s as SpotDef).label ?? "", fits, samples: samples.length, uncaught, example, badMoves });
    }
  }
  return out;
}

function main(): void {
  const layout = JSON.parse(readFileSync(ROOT + DIR + "level-layout.json", "utf8")) as Layout;
  const t0 = performance.now();
  const floors: FloorAudit[] = [];
  const at = process.argv.indexOf("--floor");
  const only = at >= 0 ? [process.argv[at + 1]!] : [];
  const rows = auditLayout(layout, ["attic"], floors, only);
  const failed = rows.filter((r) => !r.fits || r.uncaught > 0 || r.badMoves.length);
  const floorFails = floors.filter((f) => f.uncaught.length);
  const md = [
    "# Standing audit of the layout (generated by `npm run layout:audit`)",
    "",
    "Every hiding spot of `level-layout.json` re-checked without crouching (`remove-crouch`): mouse 0.36 m, seeker 1.0 m with the net origin at 0.70 m. Fit = a standing mouse fits at the spot; samples = mouse positions at the spot's height within 0.6 m (and the whole space under or inside the cover of under and inside spots); uncaught = samples no standing seeker position catches with the net; moves = moves into and out of the spot that a walking mouse fails (crouch moves walked). Stairs are flat floor here and the attic roof is 0.1 m bands.",
    "",
    "| Spot | Floor | Fit | Samples | Uncaught | Failing moves | Label |",
    "|---|---|---|---|---|---|---|",
    ...rows.map((r) => `| ${r.id} | ${r.floor} | ${r.fits ? "yes" : "**no**"} | ${r.samples} | ${r.uncaught ? `**${r.uncaught}** e.g. (${r.example!.map((v) => v.toFixed(2)).join(", ")})` : 0} | ${r.badMoves.join("; ") || "-"} | ${r.label} |`),
    "",
    "Whole-floor check (every place a mouse reaches from the floor with rises of 1.0 m and gaps of 0.8 m, not only near spots; nets only from places the seeker reaches) for the floors under the roof:",
    "",
    ...floors.map((f) => `- ${f.floor}: ${f.samples} positions, ${f.uncaught.length} uncaught${f.uncaught.length ? ` e.g. ${f.uncaught.slice(0, 6).map((p) => `(${p.map((v) => v.toFixed(2)).join(", ")})`).join(" ")}` : ""}`),
    "",
    "Seeker tours with the standing seeker (copied from `metrics.md`, which `gen-maps.mjs` writes; search times 120 / 150 / 200 s as approved, target spare at least 25%). Without crouching the seeker cannot walk under the 0.7 m tables, so the layout was changed to bring the spare back: a 0.4 m deep tea trolley against the dining-room wall (the 0.28 m gap beside the west chairs sent the seeker round the table) and a second door from the south end of the landing to the spare room by the dollhouse (the upper floor is a loop; the pram moved 1.2 m north). The tour planner also tries more orders (nearest neighbour from every first spot with 2-opt and Or-opt).",
    "",
    ...readFileSync(ROOT + DIR + "metrics.md", "utf8")
      .split("\n")
      .filter((l) => /^\| (Players|---|\d+ \|)/.test(l)),
    "",
    `Result: ${failed.length ? `${failed.length} spot(s) fail: ${failed.map((r) => r.id).join(", ")}` : "every spot passes"}${floorFails.length ? `; uncaught positions on ${floorFails.map((f) => f.floor).join(", ")}` : ""}.`,
    "",
  ].join("\n");
  if (!only.length) writeFileSync(ROOT + DIR + "standing-audit.md", md);
  console.log(md);
  console.log(`audited ${rows.length} spots in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  if (failed.length || floorFails.length) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
