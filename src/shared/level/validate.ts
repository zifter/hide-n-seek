// Level validation: the executable level contract of add-solo-bots D4 and the fairness and
// traversal rules of redesign-house-level D3. Three layers:
// - structural checks (ids, ranges, tags, zones, graph reachability): cheap, run at Worker start;
// - physics checks (walkable nodes, every nav move walked by every allowed body, spots): CI;
// - level rules on exact free space (catchability for three hider bodies, the 0.20 / 0.45
//   clearance rule, carry routes, traversal budget): CI.
// Pure; the CI script `npm run level:check` runs everything and writes the contract stamp.
import { BODY, CHEESE, PROP_KINDS, PROP_SIZE, type BodyDims } from "../constants";
import { DISGUISED_DIMS, propAabb, boxesOverlap } from "../disguise";
import { capsuleSamples, propSamples, segmentBlocked, sweep, type SweepTarget } from "../los";
import type { Box, GameMap, Vec3 } from "../map";
import { forward } from "../physics";
import { cheeseVisible } from "../cheese";
import { compileLevel, openZones, tierDef, zonesAt } from "./compile";
import { adjacency, carrierAdjacency, CellIndex, freeSpace, reachable, reverseAdjacency, shortest, standsAt, type FreeSpace } from "./freespace";
import { dimsOf, runMove, settle } from "./walk";
import { MOVES, SPOT_TAGS, TIER_IDS, type Body, type LevelDef, type NavMove, type TierId, type ZoneTier } from "./types";

export interface Issue {
  check: string;
  tier?: TierId;
  message: string;
}

export interface LevelLimits {
  /** Carry route to the nearest hole, metres (redesign-house-level D6: 10-40). */
  carryRoute: [number, number];
  /** Minimum distance of a disguise prop from the seeker spawn, metres (game-map: 6). */
  propFromSeekerSpawn: number;
}

export const FULL_LEVEL_LIMITS: LevelLimits = { carryRoute: [10, 40], propFromSeekerSpawn: 6 };

/** Clearance rule (D3): gaps under furniture are <= 0.20 m or >= 0.45 m, else shallow. */
export const CLEARANCE = { closed: 0.2, open: 0.45, maxDepth: 0.6 } as const;
/** Traversal budget (D2): required rises at most 0.55 m. */
export const MAX_REQUIRED_RISE = 0.55;
/** Generous mouse reach for "everything reachable is catchable": jump + step-up, 0.8 m gaps. */
export const MOUSE_REACH = { rise: 1.0, gap: 0.8 } as const;
/** Seeker perches are reached with hops of at most 0.5 m (D3). */
export const SEEKER_HOP = 0.5;

const dist3 = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ZONE_TIERS: readonly ZoneTier[] = ["core", "upper", "upper-west", "attic", "garden"];

// ---- Structural checks (cheap; also at Worker start) -------------------------------------------

export function structuralChecks(def: LevelDef, limits: LevelLimits = FULL_LEVEL_LIMITS): Issue[] {
  const out: Issue[] = [];
  const err = (check: string, message: string) => out.push({ check, message });
  const dupes = (kind: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) err("ids", `duplicate ${kind} id ${id}`);
      seen.add(id);
    }
  };
  dupes("zone", def.zones.map((z) => z.id));
  dupes("instance", def.instances.map((i) => i.id));
  dupes("spot", def.spots.map((s) => s.id));
  dupes("node", def.nav.nodes.map((n) => n.id));
  dupes("prop", def.props.map((p) => p.id));
  dupes("opening", def.openings.map((o) => o.id));
  if (def.formatVersion !== 1) err("format", `formatVersion ${String(def.formatVersion)}`);
  for (const t of TIER_IDS) if (!def.tiers.some((x) => x.id === t)) err("tiers", `tier ${t} missing`);

  const zones = new Map(def.zones.map((z) => [z.id, z]));
  for (const z of def.zones) {
    if (!ZONE_TIERS.includes(z.tier)) err("zones", `zone ${z.id}: unknown class ${z.tier}`);
    if (!z.mood) err("zones", `zone ${z.id}: no mood`);
    for (const n of z.neighbours) {
      const other = zones.get(n);
      if (!other) err("zones", `zone ${z.id}: neighbour ${n} does not exist`);
      else if (!other.neighbours.includes(z.id)) err("zones", `zone ${z.id}: neighbour ${n} is not symmetric`);
    }
    for (let i = 0; i < z.bounds.length; i++) {
      for (let j = i + 1; j < z.bounds.length; j++) {
        const a = z.bounds[i]!;
        const b = z.bounds[j]!;
        if (boxesOverlap({ tag: "floor", ...a }, { tag: "floor", ...b })) err("zones", `zone ${z.id}: bounds ${i} and ${j} overlap`);
      }
    }
  }
  const inOneZone = (what: string, p: Vec3, zone: string) => {
    const zs = zonesAt(def, p);
    if (zs.length !== 1) err("zones", `${what} is in ${zs.length} zones`);
    else if (zs[0]!.id !== zone) err("zones", `${what} lies in ${zs[0]!.id}, not ${zone}`);
  };
  const nodes = new Map(def.nav.nodes.map((n) => [n.id, n]));
  for (const n of def.nav.nodes) inOneZone(`node ${n.id}`, n.pos, n.zone);
  const instances = new Set(def.instances.map((i) => i.id));
  for (const s of def.spots) {
    inOneZone(`spot ${s.id}`, s.pos, s.zone);
    const n = s.node ? nodes.get(s.node) : undefined;
    if (!n) err("spots", `spot ${s.id}: node ${s.node ?? "(none)"} does not exist`);
    else if (dist3(n.pos, s.pos) > 0.5 + 1e-9) err("spots", `spot ${s.id}: node ${n.id} is ${dist3(n.pos, s.pos).toFixed(2)} m away (max 0.5)`);
    if (s.kind === "hide") {
      for (const t of s.tags ?? []) if (!SPOT_TAGS.includes(t)) err("spots", `spot ${s.id}: unknown tag ${t}`);
      if (s.exposure === undefined || s.exposure < 0 || s.exposure > 1) err("spots", `spot ${s.id}: exposure must be in [0, 1]`);
      if (!s.capacity || s.capacity < 1 || s.capacity > 3) err("spots", `spot ${s.id}: capacity must be 1-3`);
      if (!s.quality) err("spots", `spot ${s.id}: no quality`);
      for (const c of s.cover ?? []) if (!instances.has(c)) err("spots", `spot ${s.id}: cover ${c} is not an instance`);
    }
  }
  if (def.spots.filter((s) => s.kind === "seekerSpawn").length !== 1) err("spots", "exactly one seeker spawn is required");
  if (!def.spots.some((s) => s.kind === "hole")) err("spots", "no mouse hole");
  for (const i of def.instances) {
    if (!zones.has(i.zone)) err("instances", `instance ${i.id}: zone ${i.zone} does not exist`);
    if (!i.artId || !i.variant) err("instances", `instance ${i.id}: artId and variant are required`);
  }
  const seeker = def.spots.find((s) => s.kind === "seekerSpawn");
  for (const p of def.props) {
    if (!zones.has(p.zone)) err("props", `prop ${p.id}: zone ${p.zone} does not exist`);
    if (!p.artId || !p.variant) err("props", `prop ${p.id}: artId and variant are required`);
    if (!PROP_KINDS.includes(p.kind)) err("props", `prop ${p.id}: unknown kind ${p.kind}`);
    // In 3D: a prop a floor above or below the spawn is out of the seeker's first look.
    if (seeker && dist3(p.pos, seeker.pos) < limits.propFromSeekerSpawn) err("props", `prop ${p.id} is closer than ${limits.propFromSeekerSpawn} m to the seeker spawn`);
  }
  for (let i = 0; i < def.props.length; i++) {
    for (let j = i + 1; j < def.props.length; j++) {
      const a = def.props[i]!;
      const b = def.props[j]!;
      if (dist3(a.pos, b.pos) < 0.5 - 1e-9) err("props", `props ${a.id} and ${b.id} are closer than 0.5 m`);
    }
  }
  // Decor spacing covers lamps too: a lamp stands or hangs at least 0.5 m from every prop and lamp.
  for (let i = 0; i < def.lamps.length; i++) {
    const l = def.lamps[i]!;
    if (!zones.has(l.zone)) err("lamps", `lamp ${l.id}: zone ${l.zone} does not exist`);
    for (const p of def.props) if (dist3(l.pos, p.pos) < 0.5 - 1e-9) err("lamps", `lamp ${l.id} and prop ${p.id} are closer than 0.5 m`);
    for (let j = i + 1; j < def.lamps.length; j++) {
      const m = def.lamps[j]!;
      if (dist3(l.pos, m.pos) < 0.5 - 1e-9) err("lamps", `lamps ${l.id} and ${m.id} are closer than 0.5 m`);
    }
  }
  for (const m of def.nav.moves) {
    const name = `move ${m.from} -> ${m.to}`;
    if (!nodes.has(m.from) || !nodes.has(m.to)) err("moves", `${name}: unknown node`);
    if (!MOVES.includes(m.move)) err("moves", `${name}: unknown move ${String(m.move)}`);
    if (!m.bodies.length || m.bodies.some((b) => b !== "mouse" && b !== "seeker")) err("moves", `${name}: bad bodies`);
    if (m.carrierOk && (m.move === "jump" || !m.bodies.includes("mouse"))) err("moves", `${name}: a carrier move cannot be a jump and must allow the mouse`);
    if (m.gate && !ZONE_TIERS.includes(m.gate)) err("moves", `${name}: unknown gate ${m.gate}`);
  }
  for (const t of TIER_IDS) if (def.tiers.some((x) => x.id === t)) out.push(...graphChecks(def, t));
  return out;
}

/** Nodes and moves that exist in a tier (open zones and open gates). */
export function tierGraph(def: LevelDef, tier: TierId): { nodes: Set<string>; moves: NavMove[] } {
  const open = new Set(openZones(def, tier).map((z) => z.id));
  const opens = new Set(tierDef(def, tier).opens);
  const nodes = new Set(def.nav.nodes.filter((n) => open.has(n.zone)).map((n) => n.id));
  const moves = def.nav.moves.filter((m) => nodes.has(m.from) && nodes.has(m.to) && (!m.gate || opens.has(m.gate)));
  return { nodes, moves };
}

function graphReach(starts: string[], moves: NavMove[], ok: (m: NavMove) => boolean): Set<string> {
  const adj = new Map<string, string[]>();
  for (const m of moves) if (ok(m)) (adj.get(m.from) ?? adj.set(m.from, []).get(m.from)!).push(m.to);
  const seen = new Set(starts);
  const q = [...starts];
  while (q.length) for (const n of adj.get(q.pop()!) ?? []) if (!seen.has(n)) seen.add(n), q.push(n);
  return seen;
}

/** Reachability on the nav graph per tier (no physics). */
export function graphChecks(def: LevelDef, tier: TierId): Issue[] {
  const out: Issue[] = [];
  const { nodes, moves } = tierGraph(def, tier);
  const open = new Set(openZones(def, tier).map((z) => z.id));
  const spots = def.spots.filter((s) => open.has(s.zone));
  const node = (s: { node?: string }) => (s.node && nodes.has(s.node) ? s.node : null);
  const mouse = (m: NavMove) => m.bodies.includes("mouse");
  for (const sp of spots.filter((s) => s.kind === "hiderSpawn")) {
    const n = node(sp);
    if (!n) continue;
    const r = graphReach([n], moves, mouse);
    for (const t of spots.filter((s) => s.kind === "hide" || s.kind === "cheese")) {
      if (node(t) && !r.has(node(t)!)) out.push({ check: "graph", tier, message: `${t.id} is not reachable for a mouse from ${sp.id}` });
    }
  }
  const holes = spots.filter((s) => s.kind === "hole").map(node).filter((n): n is string => !!n);
  for (const c of spots.filter((s) => s.kind === "cheese")) {
    const n = node(c);
    if (!n) continue;
    const r = graphReach([n], moves, (m) => mouse(m) && m.carrierOk);
    if (!holes.some((h) => r.has(h))) out.push({ check: "graph", tier, message: `no carrier route from ${c.id} to a hole` });
  }
  const seeker = spots.find((s) => s.kind === "seekerSpawn");
  if (seeker && node(seeker)) {
    const r = graphReach([node(seeker)!], moves, (m) => m.bodies.includes("seeker"));
    const zonesReached = new Set(def.nav.nodes.filter((n) => r.has(n.id)).map((n) => n.zone));
    for (const z of open) if (!zonesReached.has(z)) out.push({ check: "graph", tier, message: `the seeker spawn does not reach zone ${z}` });
  }
  return out;
}

// ---- Physics checks (CI) ------------------------------------------------------------------------

export interface MoveTiming {
  from: string;
  to: string;
  body: Body;
  carrier: boolean;
  seconds: number;
}

export function physicsChecks(def: LevelDef, tier: TierId, map: GameMap, timings?: MoveTiming[]): Issue[] {
  const out: Issue[] = [];
  const { nodes, moves } = tierGraph(def, tier);
  const byId = new Map(def.nav.nodes.map((n) => [n.id, n]));
  // Walkable nodes for the bodies of their moves.
  for (const id of nodes) {
    const n = byId.get(id)!;
    const touching = moves.filter((m) => m.from === id || m.to === id);
    const bodies = new Set(touching.flatMap((m) => m.bodies));
    for (const b of bodies) {
      const dims = dimsOf(b);
      const s = settle(map, dims, n.pos);
      if (!standsAt(map.boxes, dims, dims.height, n.pos[0], n.pos[2], s.pos[1]) || Math.abs(s.pos[1] - n.pos[1]) > 0.05) {
        out.push({ check: "nodes", tier, message: `node ${id}: a ${b} body does not stand there (settles at y ${s.pos[1].toFixed(2)})` });
      }
    }
  }
  // Every move walked by each allowed body (and by a carrier for carrier moves) within 3 s.
  for (const m of moves) {
    const a = byId.get(m.from)!.pos;
    const b = byId.get(m.to)!.pos;
    for (const body of m.bodies) {
      for (const carrier of body === "mouse" && m.carrierOk ? [false, true] : [false]) {
        const r = runMove(map, body, a, b, { move: m.move, carrier });
        timings?.push({ from: m.from, to: m.to, body, carrier, seconds: r.seconds });
        if (!r.ok) out.push({ check: "moves", tier, message: `${m.move} ${m.from} -> ${m.to} fails for ${carrier ? "a carrier" : `the ${body}`} (ends at ${r.end.map((v) => v.toFixed(2)).join(", ")})` });
      }
    }
  }
  out.push(...propPlacementChecks(map).map((message) => ({ check: "props", tier, message })));
  // Hide spots fit the mouse body (there is no crouching: remove-crouch); spawns fit their bodies.
  const open = new Set(openZones(def, tier).map((z) => z.id));
  for (const s of def.spots.filter((x) => open.has(x.zone))) {
    if (s.kind === "hide" && !standsAt(map.boxes, BODY.hider, BODY.hider.height, s.pos[0], s.pos[2], s.pos[1])) out.push({ check: "spots", tier, message: `hide spot ${s.id}: a mouse does not fit there` });
    if (s.kind === "hiderSpawn" && !standsAt(map.boxes, BODY.hider, BODY.hider.height, s.pos[0], s.pos[2], s.pos[1])) out.push({ check: "spots", tier, message: `hider spawn ${s.id}: a mouse does not stand there` });
    if (s.kind === "seekerSpawn" && !standsAt(map.boxes, BODY.seeker, BODY.seeker.height, s.pos[0], s.pos[2], s.pos[1])) out.push({ check: "spots", tier, message: `seeker spawn ${s.id}: the seeker does not stand there` });
  }
  return out;
}

/**
 * Decor props rest on something and clip nothing: the whole footprint lies on the top face of one
 * box at the prop's base height, and the prop box overlaps no box of the compiled map.
 */
export function propPlacementChecks(map: Pick<GameMap, "boxes" | "props">): string[] {
  const out: string[] = [];
  // Floating-point tolerance only: a 1 mm slack let a prop overhang and float (or sink) by 0.9 mm.
  const eps = 1e-9;
  for (const p of map.props) {
    const b = propAabb(p.kind, p.pos, p.yaw);
    const support = map.boxes.some(
      (s) => Math.abs(s.max[1] - p.pos[1]) < eps && s.min[0] <= b.min[0] + eps && s.max[0] >= b.max[0] - eps && s.min[2] <= b.min[2] + eps && s.max[2] >= b.max[2] - eps,
    );
    if (!support) out.push(`prop ${p.id}: its footprint is not on one surface at y ${p.pos[1].toFixed(2)} (overhangs its support)`);
    const inner: Box = { tag: b.tag, min: [b.min[0] + eps, b.min[1] + eps, b.min[2] + eps], max: [b.max[0] - eps, b.max[1] - eps, b.max[2] - eps] };
    const hit = map.boxes.find((s) => boxesOverlap(inner, s));
    if (hit) out.push(`prop ${p.id}: clips a ${hit.tag} box at ${hit.min.map((v) => v.toFixed(2)).join(", ")}`);
  }
  return out;
}

// ---- Level rules on exact free space (CI) --------------------------------------------------------

export interface RuleMetrics {
  cells: { mouse: number; seeker: number };
  hiderSamples: number;
  seekerSamples: number;
  sweepsTested: number;
  /** Shortest carry route per cheese spot to the nearest hole (metres), and per hole. */
  carry: Record<string, { nearest: number; worst: number; perHole: Record<string, number> }>;
}

interface HiderSample {
  pos: Vec3;
  body: "mouse" | `prop:${string}`;
  /** Disguise yaw (radians) for prop bodies. */
  yaw?: number;
}

/** Disguise yaws swept for catchability: every 45 degrees (a box repeats after 180). */
export const DISGUISE_YAWS = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4];

/** Reachable cells of a body (its one height: there is no crouching) from start points. */
function reachableSpace(map: GameMap, dims: BodyDims, starts: Vec3[], maxRise: number, gap: number) {
  const space = freeSpace(map, dims, dims.height);
  const cIdx = new CellIndex(space.cells);
  // Moves between heights need a clear path (no reach through a floor slab, a board or a wall).
  const colliders = map.grid ?? map.boxes;
  const adj = adjacency(space, gap, (a, b) => segmentBlocked(a, b, colliders));
  const startCells = starts.map((p) => cIdx.at([p[0], p[1], p[2]])?.id).filter((x): x is number => x !== undefined);
  const reach = reachable(space, adj, startCells, maxRise);
  return { space, cIdx, adj, reach, startCells };
}

export function levelRules(def: LevelDef, tier: TierId, map: GameMap, limits: LevelLimits = FULL_LEVEL_LIMITS): { issues: Issue[]; metrics: RuleMetrics } {
  const issues: Issue[] = [];
  const open = new Set(openZones(def, tier).map((z) => z.id));
  const spots = def.spots.filter((s) => open.has(s.zone));
  const hiderStarts = spots.filter((s) => s.kind === "hiderSpawn").map((s) => s.pos);
  const seekerStart = spots.filter((s) => s.kind === "seekerSpawn").map((s) => s.pos);

  // Hiders: mouse-body reach from the hider spawns with the generous mouse reach.
  const mouse = reachableSpace(map, BODY.hider, hiderStarts, MOUSE_REACH.rise, MOUSE_REACH.gap);
  const seeker = reachableSpace(map, BODY.seeker, seekerStart, SEEKER_HOP, 0);

  // Hider positions: every free sample of a reachable cell (centre and corners inset 1 mm), each
  // exactly coincident position once (corners of neighbouring cells are inset on either side of a
  // split line, often an occlusion edge, so they stay distinct). The bodies are generated per
  // position while testing (the mouse, then every legal disguise pose), so the samples are never
  // all held in memory (tier M has about 14 M of them).
  const positions: Vec3[] = [];
  {
    const seen = new Set<string>();
    for (const c of mouse.space.cells) {
      if (!mouse.reach.has(c.id)) continue;
      for (const p of c.samples) {
        const k = `${p[0]}|${p[1]}|${p[2]}`;
        if (seen.has(k)) continue;
        seen.add(k);
        positions.push(p);
      }
    }
  }
  // Disguised hiders move with the mouse body; the net tests the prop box.
  const propBoxesBlocked = (kind: (typeof PROP_KINDS)[number], p: Vec3, yaw: number) => {
    const b = propAabb(kind, p, yaw);
    const shrunk: Box = { tag: b.tag, min: [b.min[0] + 1e-3, b.min[1] + 1e-3, b.min[2] + 1e-3], max: [b.max[0] - 1e-3, b.max[1] - 1e-3, b.max[2] - 1e-3] };
    return (map.grid ? map.grid.near(shrunk.min[0], shrunk.min[2], shrunk.max[0], shrunk.max[2]) : map.boxes).some((x) => boxesOverlap(x, shrunk));
  };
  // Every legal pose at a position: the mouse, and each disguise at every swept yaw where the prop
  // box does not overlap a collider.
  function* hiderSamplesAt(p: Vec3): Generator<HiderSample> {
    yield { pos: p, body: "mouse" };
    for (const kind of PROP_KINDS) for (const yaw of DISGUISE_YAWS) if (!propBoxesBlocked(kind, p, yaw)) yield { pos: p, body: `prop:${kind}`, yaw };
  }
  let hiderSampleCount = 0;

  const seekerSamples: { pos: Vec3 }[] = [];
  for (const c of seeker.space.cells) if (seeker.reach.has(c.id)) for (const p of c.samples) seekerSamples.push({ pos: p });
  // Spatial hash of seeker samples (0.5 m).
  const buckets = new Map<string, number[]>();
  seekerSamples.forEach((s, i) => {
    const k = `${Math.floor(s.pos[0] / 0.5)},${Math.floor(s.pos[2] / 0.5)}`;
    (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(i);
  });
  const colliders = map.grid ?? map.boxes;
  let sweepsTested = 0;
  const uncaught: HiderSample[] = [];
  const reach = 2.1;
  for (const hs of (function* () {
    for (const p of positions) yield* hiderSamplesAt(p);
  })()) {
    hiderSampleCount++;
    const isProp = hs.body.startsWith("prop:");
    const h = hs.body === "mouse" ? BODY.hider.height : DISGUISED_DIMS.height;
    const kind = isProp ? (hs.body.slice(5) as (typeof PROP_KINDS)[number]) : null;
    const topY = hs.pos[1] + (kind ? PROP_SIZE[kind][1] : h);
    // Search seeker positions in rings of 0.5 m buckets outward; stop at the first catch.
    let caught = false;
    const hbx = Math.floor(hs.pos[0] / 0.5);
    const hbz = Math.floor(hs.pos[2] / 0.5);
    const rings = Math.ceil(reach / 0.5) + 1;
    for (let k = 0; k <= rings && !caught; k++) {
      const cand: { i: number; d: number }[] = [];
      for (let bx = hbx - k; bx <= hbx + k; bx++) {
        for (let bz = hbz - k; bz <= hbz + k; bz++) {
          if (Math.max(Math.abs(bx - hbx), Math.abs(bz - hbz)) !== k) continue;
          for (const i of buckets.get(`${bx},${bz}`) ?? []) {
            const sp = seekerSamples[i]!;
            const d = Math.hypot(sp.pos[0] - hs.pos[0], sp.pos[2] - hs.pos[2]);
            if (d > reach) continue;
            if (sp.pos[1] < hs.pos[1] - 1.0 || sp.pos[1] > topY + 0.2) continue;
            cand.push({ i, d });
          }
        }
      }
      cand.sort((p, q) => p.d - q.d);
      for (const { i } of cand) {
        const sp = seekerSamples[i]!;
        const dx = hs.pos[0] - sp.pos[0];
        const dz = hs.pos[2] - sp.pos[2];
        const yaw = Math.hypot(dx, dz) < 1e-6 ? 0 : Math.atan2(-dx, -dz);
        const target: SweepTarget = { id: "h", samples: kind ? propSamples(hs.pos, kind, hs.yaw ?? 0) : capsuleSamples(hs.pos, BODY.hider.radius, h, sp.pos) };
        sweepsTested++;
        if (sweep({ pos: sp.pos, yaw, dims: BODY.seeker }, [target], colliders).length) {
          caught = true;
          break;
        }
      }
    }
    if (!caught) uncaught.push(hs);
  }
  if (uncaught.length) {
    const label = (u: HiderSample) => (u.yaw !== undefined ? `${u.body}@${Math.round((u.yaw * 180) / Math.PI)}` : u.body);
    const byBody = new Map<string, number>();
    for (const u of uncaught) byBody.set(label(u), (byBody.get(label(u)) ?? 0) + 1);
    const show = uncaught.slice(0, 5).map((u) => `${label(u)} at (${u.pos.map((v) => v.toFixed(2)).join(", ")})`).join("; ");
    // Per zone: the count of uncaught mouse positions and one example, to find every pocket at once.
    const byZone = new Map<string, { n: number; at: Vec3 }>();
    for (const u of uncaught) {
      if (u.body !== "mouse") continue;
      const z = zonesAt(def, u.pos)[0]?.id ?? "outside";
      const e = byZone.get(z);
      if (e) e.n++;
      else byZone.set(z, { n: 1, at: u.pos });
    }
    const zones = [...byZone].map(([z, e]) => `${z} ${e.n} e.g. (${e.at.map((v) => v.toFixed(2)).join(", ")})`).join("; ");
    issues.push({ check: "catchability", tier, message: `${uncaught.length} reachable hider positions cannot be caught by the net (${[...byBody].map(([b, n]) => `${b} ${n}`).join(", ")}): ${show}${zones ? `; mouse positions by zone: ${zones}` : ""}` });
  }

  // Clearance rule: gaps of 0.21-0.44 m only where every point under them is within 0.6 m of an open edge.
  {
    const cells = mouse.space.cells;
    const covered = (c: (typeof cells)[number]) => {
      const cx = (c.x0 + c.x1) / 2;
      const cz = (c.z0 + c.z1) / 2;
      return map.boxes.some((b) => {
        const g = b.min[1] - c.y;
        return g > CLEARANCE.closed + 1e-6 && g < CLEARANCE.open - 1e-6 && cx >= b.min[0] && cx <= b.max[0] && cz >= b.min[2] && cz <= b.max[2];
      });
    };
    const sources = new Map<number, number>();
    const cov = new Set<number>();
    for (const c of cells) {
      if (!mouse.reach.has(c.id)) continue;
      if (covered(c)) cov.add(c.id);
      else sources.set(c.id, 0);
    }
    if (cov.size) {
      const d = shortest(mouse.space, mouse.adj, sources, (rise) => Math.abs(rise) < 1e-6);
      const deep = [...cov].filter((id) => d[id]! > CLEARANCE.maxDepth);
      if (deep.length) {
        const c = cells[deep[0]!]!;
        issues.push({ check: "clearance", tier, message: `${deep.length} cells under a 0.21-0.44 m gap are deeper than ${CLEARANCE.maxDepth} m from an open edge, e.g. (${((c.x0 + c.x1) / 2).toFixed(2)}, ${c.y.toFixed(2)}, ${((c.z0 + c.z1) / 2).toFixed(2)})` });
      }
    }
  }

  // Traversal budget: every hide and cheese spot is reachable with rises of at most 0.55 m.
  {
    const strict = reachable(mouse.space, mouse.adj, mouse.startCells, MAX_REQUIRED_RISE);
    for (const s of spots.filter((x) => x.kind === "hide" || x.kind === "cheese")) {
      // A cheese spot is reached when any legal pickup position is.
      const cellsNear = s.kind === "hide" ? [mouse.cIdx.at(s.pos)].filter(Boolean) : mouse.space.cells.filter((c) => c.samples.some((p) => dist3(p, s.pos) <= CHEESE.pickupRange));
      if (!cellsNear.some((c) => strict.has(c!.id))) issues.push({ check: "traversal", tier, message: `${s.id} needs a rise above ${MAX_REQUIRED_RISE} m` });
    }
  }

  // Carry routes (D6): the carrier graph has only physics-verified moves (walk, step up
  // at most 0.3 m, drop). Distances to each hole are searched backwards from the hole, so every
  // legal pickup position is checked on its own, and every cell a carrier can reach from a pickup
  // (every edge it may drop from) must still reach a hole: nothing strands a carrier.
  const carry: RuleMetrics["carry"] = {};
  {
    const holes = spots.filter((s) => s.kind === "hole");
    const fs: FreeSpace = mouse.space;
    const carrierAdj = carrierAdjacency(map, fs, (from, to) => {
      const r = runMove(map, "mouse", from, to, { move: "walk", carrier: true }, 2);
      let length = 0;
      for (let i = 1; i < r.trace.length; i++) length += Math.hypot(r.trace[i]![0] - r.trace[i - 1]![0], r.trace[i]![2] - r.trace[i - 1]![2]);
      return { end: r.end, length };
    });
    const back = reverseAdjacency(carrierAdj);
    const toHole = new Map<string, Float64Array>();
    for (const h of holes) {
      const src = new Map<number, number>();
      for (const cell of fs.cells) {
        const cx = (cell.x0 + cell.x1) / 2;
        const cz = (cell.z0 + cell.z1) / 2;
        if (Math.hypot(cx - h.pos[0], cz - h.pos[2]) <= CHEESE.holeZone && Math.abs(cell.y - h.pos[1]) <= 0.5) src.set(cell.id, 0);
      }
      toHole.set(h.id, shortest(fs, back, src, () => true));
    }
    const nearestFrom = (cell: number) => Math.min(...holes.map((h) => toHole.get(h.id)![cell]!));
    const where = (id: number) => {
      const c = fs.cells[id]!;
      return `(${((c.x0 + c.x1) / 2).toFixed(2)}, ${c.y.toFixed(2)}, ${((c.z0 + c.z1) / 2).toFixed(2)})`;
    };
    for (const c of spots.filter((x) => x.kind === "cheese")) {
      const pickups = new Map<number, number>();
      for (const cell of fs.cells) {
        for (const p of cell.samples) {
          if (dist3(p, c.pos) <= CHEESE.pickupRange && cheeseVisible(map, p, c.pos)) {
            const cx = (cell.x0 + cell.x1) / 2;
            const cz = (cell.z0 + cell.z1) / 2;
            const d = Math.hypot(p[0] - cx, p[2] - cz);
            pickups.set(cell.id, Math.min(pickups.get(cell.id) ?? Infinity, d));
          }
        }
      }
      if (!pickups.size) {
        issues.push({ check: "carry", tier, message: `${c.id}: no legal pickup position` });
        continue;
      }
      const perHole: Record<string, number> = {};
      for (const h of holes) {
        const best = Math.min(...[...pickups].map(([id, off]) => toHole.get(h.id)![id]! + off));
        perHole[h.id] = Math.round(best * 10) / 10;
        if (!Number.isFinite(best)) issues.push({ check: "carry", tier, message: `${c.id}: no carrier route to ${h.id}` });
      }
      // Every pickup on its own, against every hole (D3: both holes reachable from every pickup).
      let nearest = Infinity;
      let worst = -Infinity;
      for (const [id, off] of pickups) {
        for (const h of holes) {
          if (Number.isFinite(nearestFrom(id)) && !Number.isFinite(toHole.get(h.id)![id]!)) issues.push({ check: "carry", tier, message: `${c.id}: a carrier picking up at ${where(id)} cannot reach ${h.id}` });
        }
        const d = nearestFrom(id) + off;
        if (!Number.isFinite(d)) {
          issues.push({ check: "carry", tier, message: `${c.id}: a carrier picking up at ${where(id)} cannot reach any hole` });
          continue;
        }
        nearest = Math.min(nearest, d);
        worst = Math.max(worst, d);
        if (d < limits.carryRoute[0] || d > limits.carryRoute[1]) issues.push({ check: "carry", tier, message: `${c.id}: carry route from the pickup at ${where(id)} to the nearest hole is ${d.toFixed(1)} m (allowed ${limits.carryRoute[0]}-${limits.carryRoute[1]} m)` });
      }
      // Every cell a carrier can reach from a pickup (drops included) must still reach a hole.
      const reach = new Set<number>(pickups.keys());
      const q = [...pickups.keys()];
      while (q.length) for (const e of carrierAdj.out[q.pop()!]!) if (!reach.has(e.to)) reach.add(e.to), q.push(e.to);
      const stranded = [...reach].filter((id) => !Number.isFinite(nearestFrom(id)));
      if (stranded.length) issues.push({ check: "carry", tier, message: `${c.id}: ${stranded.length} cells a carrier can reach (by walking or dropping) strand it with no route to a hole, e.g. ${where(stranded[0]!)}` });
      // Every edge a carrier may drop from (every cell it can reach) must still reach every hole.
      for (const h of holes) {
        const cut = [...reach].filter((id) => Number.isFinite(nearestFrom(id)) && !Number.isFinite(toHole.get(h.id)![id]!));
        if (cut.length) issues.push({ check: "carry", tier, message: `${c.id}: ${cut.length} cells a carrier can reach from a pickup cannot reach ${h.id}, e.g. ${where(cut[0]!)}` });
      }
      carry[c.id] = { nearest: Math.round(nearest * 10) / 10, worst: Math.round(worst * 10) / 10, perHole };
    }
  }

  return {
    issues,
    metrics: {
      cells: { mouse: mouse.space.cells.length, seeker: seeker.space.cells.length },
      hiderSamples: hiderSampleCount,
      seekerSamples: seekerSamples.length,
      sweepsTested,
      carry,
    },
  };
}

// ---- Entry points --------------------------------------------------------------------------------

export interface TierReport {
  tier: TierId;
  boxes: number;
  compileMs: number;
  physicsMs: number;
  rulesMs: number;
  metrics?: RuleMetrics;
  moves: MoveTiming[];
}

export interface ValidationReport {
  issues: Issue[];
  tiers: TierReport[];
}

/** The bots' level contract (add-solo-bots D4): structural, graph and physics checks per tier. */
export function validateBotLevel(def: LevelDef, limits: LevelLimits = FULL_LEVEL_LIMITS, now: () => number = () => performance.now(), only: readonly TierId[] = TIER_IDS): ValidationReport {
  const issues = structuralChecks(def, limits);
  const tiers: TierReport[] = [];
  for (const t of only) {
    const t0 = now();
    const map = compileLevel(def, t);
    const t1 = now();
    const moves: MoveTiming[] = [];
    issues.push(...physicsChecks(def, t, map, moves));
    tiers.push({ tier: t, boxes: map.boxes.length, compileMs: t1 - t0, physicsMs: now() - t1, rulesMs: 0, moves });
  }
  return { issues, tiers };
}

/** Everything: the bot contract plus the level rules of redesign-house-level D3. */
export function validateLevel(def: LevelDef, limits: LevelLimits = FULL_LEVEL_LIMITS, now: () => number = () => performance.now(), tiers: readonly TierId[] = TIER_IDS): ValidationReport {
  const report = validateBotLevel(def, limits, now, tiers);
  // Tiers that compile to the same map and open the same spots share one rules run.
  const cache = new Map<string, ReturnType<typeof levelRules>>();
  for (const tr of report.tiers) {
    const map = compileLevel(def, tr.tier);
    const open = openZones(def, tr.tier).map((z) => z.id);
    const key = JSON.stringify([map.boxes, open]);
    const t0 = now();
    let r = cache.get(key);
    if (!r) cache.set(key, (r = levelRules(def, tr.tier, map, limits)));
    tr.rulesMs = now() - t0;
    tr.metrics = r.metrics;
    report.issues.push(...r.issues.map((i) => ({ ...i, tier: tr.tier })));
  }
  return report;
}

export { forward };
