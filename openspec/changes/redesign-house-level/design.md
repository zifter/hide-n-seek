# Design: Redesign the house level

## Context

- The runtime map is a list of axis-aligned boxes shared by client collision, the client net
  preview and server line of sight (`add-playable-mvp` design D7). That stays: boxes remain the
  gameplay source of truth, and art is visual only.
- Bodies and movement (shared constants, unchanged): mouse radius 0.16 m, height 0.36 m
  (crouched 0.22 m); seeker radius 0.25 m, height 1.0 m (crouched 0.6 m); both walk at 3.0 m/s
  and jump with 4.6 m/s against 15 m/s² gravity (apex about 0.70 m), with a 0.3 m automatic
  step-up. Carriers move at 75% and cannot jump; disguised hiders at 40%, crouched body, no
  jump.
- Net: reach 1.8 m (+0.3 m tolerance), 90° (+20°), sample points must lie between 0.2 m below
  and 1.0 m above the seeker's feet, with clear line of sight from the seeker's chest (70% of
  current body height: 0.70 m standing, 0.42 m crouched).
- Seeking lasts 100-210 s by player count (D19). Hiding lasts 30 s.
- The house stays real-size (rooms 2.8 m high). "Mouse scale" means the player is tiny in a
  normal house, so every chair, shelf and gap under a bed is terrain.

Companion files in this change:
- `zones.md`: one sheet per zone (landmarks, clutter, hiding spots, routes, loops, props,
  cheese, pranks, spawns).
- `layout/level-layout.json`: the layout proposal v0 (the data behind the maps).
- `layout/gen-maps.mjs`: renders the SVGs and computes `layout/metrics.md` (node, no deps).
- `maps/floor-0-cellar.svg`, `maps/floor-1-ground-garden.svg`, `maps/floor-2-upper.svg`,
  `maps/floor-3-attic.svg`: top-down plans with furniture, routes, spots and legend.

## Goals / Non-Goals

**Goals:**
- Many times richer locations: density and height, not a bigger floor plan.
- Every hiding place is beatable by a seeker who searches well; every chase has a way out.
- Cheese runs that are tense but possible: exposed pickups, 10-40 m carries, two holes on
  different floors.
- Navigation that works on a phone: no pixel-precise jumps, wide landings, funnels into gaps.
- A data format the engine, the validator, the art worker and the bots can all read.

**Non-Goals:**
- Visual style, lighting, models (art change). New mechanics such as climbing or physics.

## Decisions

### D1. Richness from density and height, not area

| | MVP gray box | This layout |
|---|---|---|
| Zones | 6 | 17 (14 rooms, garden, shed, 2-part cellar) |
| Floors | ground, attic | cellar, ground, upper, attic + garden |
| Furniture pieces | ~45 boxes | ~180 pieces (~700 boxes compiled with walls and stairs) |
| Hiding spots designed | none listed | 72 (21 obvious, 32 clever, 19 risky) |
| Disguise props | 20 | 77 (mug 13, jar 28, slipper 9, book 15, cactus 12) |
| Doors / lamps | 6 / 6 | 19 / 16 |
| Mouse-only passages | 0 | 8 (crack, floor slot, laundry chute, two-part chimney chase, pipe gap, vent, shed gap) |

The house footprint stays 20 x 14 m per floor; the garden is 28 x 14 m. Each room is built in
three height layers:
1. **Floor layer** (0-0.45 m): open floor, under-furniture spaces, baskets, sacks, rugs.
2. **Furniture layer** (0.45-1.0 m): chair seats, tables, counters, beds, sofa, washer.
3. **High layer** (1.0-1.35 m): open shelves, mantel, piano top, spice shelf. Always "risky":
   visible from across the room and reachable by the net only from a perch (D3).
Anything above 1.35 m is out of reach for mice (shelf tops at 1.8-2.4 m, wardrobes, fridge).

### D2. Traversal budget (mobile-friendly)

- **Step** (≤ 0.30 m rise): no jump needed; carriers and disguised hiders can use it. Every
  carrier route and every exit from a pit or drop zone uses steps only.
- **Hop** (0.31-0.50 m rise): one jump with large margin (apex 0.70 m). All optional routes.
- **Never required**: rises above 0.55 m or gaps wider than 0.8 m. (0.55-0.75 m rises are
  possible but timing-sensitive, so they only appear on surfaces that also have a hop route.)
- **Landing pads** are at least 0.40 x 0.40 m (mouse diameter 0.32 m).
- **Mouse-only gaps** are 0.40-0.44 m wide (the mouse fits with 4-6 cm spare, the seeker's
  0.50 m body does not) and have a flared mouth at least 0.8 m wide, so walls slide a joystick
  player in instead of stopping them.
- **One-way drops** (laundry chute, chimney chase, table edges) always land on a step-level
  surface in a zone with at least two exits.
- Stairs: 0.2 m rise per step for the house stairs, 0.3 m for crate/attic stairs (within the
  automatic step-up).

### D3. Fairness: everything reachable is catchable

The net is close-range with a height band and line of sight, so geometry can make a spot
uncatchable. The level rules close every such case:

- **Clearance rule (0.25 / 0.45)**: the gap under furniture is either ≤ 0.25 m (nobody fits),
  or ≥ 0.45 m (a crouched seeker's chest at 0.42 m sees under it and the net sweeps 2.1 m
  in). Gaps of 0.26-0.44 m are allowed only when no point is more than 0.6 m from an open
  edge. Example: the sofa stands on tall 0.45 m legs, the tablecloth ends at 0.45 m.
- **Surface rule**: a hider-standable surface at height h above the floor the seeker stands
  on is catchable from that floor if h ≤ 0.65 m (the chest at 0.70 m looks across it). Surfaces
  at 0.66-1.35 m need a **seeker perch** within 1.5 m: a chair, stool, step, log basket, bench,
  sofa seat, counter or stove the seeker can step or hop onto (≤ 0.5 m per hop), with its top
  at least h − 0.65 m. Perches are marked red on the maps. Counters are perches themselves: a
  crouched seeker fits under the wall cupboards (1.55 m).
- **Depth rule**: no mouse-only space is deeper than 1.6 m from a point where the seeker can
  stand or crouch with line of sight (woodpile tunnels 2 m long are open at both ends; attic
  eaves are 0.9 m deep).
- **Reachability is generous**: a perfect jump reaches 0.70 m and the 0.3 m step-up adds the
  rest, so a mouse can mount any surface up to about 1.0 m above where it stands. The validator
  therefore treats every surface within 1.0 m of a reachable neighbour as reachable, even if no
  designed route leads there. Tops meant to be out of reach are more than 1.05 m above every
  neighbour (pantry shelf 1.35 m → top 2.5 m; bookcase 1.2 m → top 2.3 m; rain barrel,
  compost and woodpile 1.2 m from the ground; railings 1.1 m). Thin boxes count too: the
  physics lets a mouse stand on a 5 cm rail, so rails are 1.1 m and the bicycle is soft decor.
- **Validator**: the level checker samples hider positions on every standable surface (0.25 m
  grid) and searches for a seeker position on seeker-standable surfaces (with perches) from
  which the shared `sweep()` catches that hider. Any uncatchable sample fails CI. This uses
  the real net code, so tolerance changes are covered automatically.

### D4. Play area scales with player count

| Tier | Players | Open zones | Seeking | Patrol lap | Laps in the round |
|---|---|---|---|---|---|
| S | 2-4 | ground floor + cellar | 100-110 s | ~181 m / 60 s | 1.7-1.8 |
| M | 5-7 | + upper floor | 125-160 s | ~286 m / 95 s | 1.3-1.7 |
| L | 8-10 | + attic, garden, shed | 175-210 s | ~397 m / 132 s | 1.3-1.6 |

(Patrol lap: nearest-neighbour tour of every room node from the seeker spawn with a 1.2
detour factor; see `layout/metrics.md`.)

- Gates are solid closed doors (collider + line-of-sight blocker) at the stair foot (opens in
  M), at the attic stair foot (opens in L), and on the front door, back door, sunroom garden
  door, sunroom vent and cellar bulkhead (open in L).
- The room server picks the tier from the number of players in the round when hiding starts,
  stores it in the round, and sends it to clients; it does not change mid-round, like the
  seeking length.
- Cheese placement, hider spawns and disguise prop availability use only open zones. Both
  holes are in tier S zones, so they exist in every round. Tier S has 5 cheese spots, M 6, L 8.
- Ghosts may fly anywhere; pranks in closed zones are harmless.
- Why: one map that suits 2 and 10 players. A 2-player round cannot search 600 m² of
  furniture in 100 s; a 10-player round needs room to spread out. The alternative (always
  open) is the fallback if the owner rejects tiers: then the attic and garden get 2 extra cheese
  spots and the 2-4 player seeking time should be re-tuned at the playtest.

### D5. Zones and flow (summary; details in `zones.md`)

- **Ground floor hub-and-loop.** The hall is the hub (seeker spawn, front door, both stairs,
  doors to kitchen, mudroom and dining room). Around it run two loops: west (kitchen → pantry
  → mudroom → hall) and east (kitchen → living → dining → hall, with the sunroom as a side
  loop via two doors). A mouse-only crack behind the dresser connects kitchen and living room.
- **Cellar** under the west half: boiler room and jam cellar joined by two arches around a
  wall; entries by the hall stair (everyone), the pantry floor slot plus crate stair (mouse,
  both ways, carrier-legal) and the garden bulkhead (tier L).
- **Upper floor** ring: landing → bedroom → spare room → landing and landing → sewing room →
  bedroom, plus the bathroom pipe gap to the sewing room and the one-way laundry chute down to
  the mudroom. The chimney chase drops from the attic to the bedroom and from the bedroom to
  the living room.
- **Attic**: open ridge corridor with clutter islands, mouse-only eaves on both long sides.
  Exits: the attic stair and the chimney chase (one-way).
- **Garden**: porch, vegetable beds, washing line, woodpile tunnels, birdbath, apple tree and a
  shed with a door and a back mouse gap. Four doors to the house plus the bulkhead.

Every zone has at least two exits for hiders (counting mouse-only and one-way exits), and the
hider movement graph is strongly connected in every tier (`metrics.md`, connectivity).

### D6. Cheese spots and mouse holes

| # | Spot | Height | Tier | Carry to nearest hole |
|---|---|---|---|---|
| C1 | kitchen counter by the stove | 0.90 m | S | 22.6 m (cellar) / 23.9 m (sunroom) |
| C2 | pantry flour sacks | 0.50 m | S | 19.7 m (cellar, via slot) |
| C3 | living-room hearth | 0.10 m | S | 15.4 m (sunroom) |
| C4 | dining table | 0.75 m | S | 11.8 m (sunroom) |
| C5 | cellar coal bin | 0.60 m | S | 11.0 m (cellar) |
| C6 | bedroom nightstand | 0.60 m | M | 23.5 m (sunroom, via chimney chase) |
| C7 | shed potting bench | 0.90 m | L | 15.1 m (sunroom, via garden door/vent) |
| C8 | attic trunk | 0.50 m | L | 25.1 m (sunroom, via chimney chase) |

- Holes: **sunroom** (ground floor, east, foot of the plant theatre; approached from the
  living room door, the dining double door, and in tier L the garden door and vent) and **jam
  cellar** (below, behind the jam shelves; approached by the hall stair, the pantry slot and
  crate stair, and in tier L the bulkhead). They are about 19-20 m from the seeker spawn by
  foot, on different floors, so one seeker cannot watch both.
- Rule change: every spot has a **carrier route of 10-40 m** to its nearest hole (no jumps;
  drops and mouse gaps allowed) and a route to both holes. The MVP's "8 m straight line" rule is
  dropped because it ignores floors (C4 is 4.6 m from the cellar hole in a straight line but
  20 m by foot). Pickup spots stay exposed: every spot is visible from at least one doorway.
- Variety: three floor-level spots, three furniture-top spots, two on upper floors, one
  outdoors; four zones lead to the sunroom hole, two to the cellar hole.

### D7. Spawns

- **Seeker**: hall, (-4.6, 0, 3.0), facing north toward the kitchen door. No disguise prop
  within 6 m (rule from the MVP; the hall, mudroom and landing carry boots and wellies, which
  are not disguise kinds).
- **Hiders**: 12 distinct points, all in tier S zones (kitchen 3, pantry 1, mudroom 1, living
  3, dining 1, sunroom 1, cellar 2), so every tier has at least 10. Hiders have 30 s (90 m of
  walking) to reach upper floors in bigger tiers.

### D8. Sightlines and chokepoints

Long views give the seeker information without making rooms empty: front door → kitchen
(13 m), kitchen → living room through the doorway (18 m), dining → sunroom (10 m), cellar axis
(12 m), sewing room → bedroom (13 m), attic ridge (13 m), porch → shed (13 m) and the garden
east-west line (27 m). Each long view is broken by low clutter that hides a crouched mouse
but not a moving one. Chokepoints (hall vestibule, kitchen door, living/dining arch, stair
foot and top, attic stair foot, cellar stair foot, shed door, porch steps) always have a
mouse-only bypass nearby.

### D9. Ghost prank objects

No new kinds. All 77 disguise props, 19 doors and 16 lamps are prank targets. Every zone has
at least one door or lamp, and props cluster in shelves and tables so a ghost hovering near a
cluster can make several real props wobble (random target within 2 m, unchanged).

### D10. Level description format

The runtime `GameMap` stays (boxes, areas, props, doors, lamps, spots, spawns). It is
compiled from a richer, versioned `LevelDef` that is the single source for the engine, the
validator, the art change and bots:

```ts
// src/shared/level/types.ts (proposal)
export interface LevelDef {
  id: "grandma-house";
  version: 2;
  floors: { id: FloorId; y: number; ceiling: number }[];
  tiers: { id: "S" | "M" | "L"; minPlayers: number; maxPlayers: number; opens: ZoneTier[] }[];
  zones: { id: ZoneId; floor: FloorId; rect: Rect; tier: ZoneTier; nameKey: string; ambience?: string }[];
  /** Logical furniture: gameplay footprint plus art hooks. Compiled into colliders. */
  furniture: {
    id: string; zone: ZoneId; rect: Rect; y: [number, number];
    shape: "block" | "table" | "raised" | "shelves" | "steps" | "hang" | "bush";
    levels?: number[];            // shelf or step heights
    clearance?: number;           // raised: gap under the body
    tags?: ("landmark" | "perch" | "step" | "soft" | "noLos")[];
    artKey?: string;              // e.g. "kitchen/welsh-dresser"; owned by the art change
    colliders?: Box[];            // optional hand-made override of the compiled boxes
  }[];
  openings: { id: string; kind: "door" | "arch" | "mouseGap" | "floorSlot" | "chute" | "gate";
    floor: FloorId; wall?: "x" | "z"; at?: number; span?: [number, number]; rect?: Rect;
    gate?: "M" | "L" }[];
  stairs: { id: string; rect: Rect; up: "N" | "S" | "E" | "W"; from: number; to: number; steps: number }[];
  walls: { thickness: number; height: number };  // walls are generated from zone rects minus openings
  props: PropInstance[]; doors: DoorInstance[]; lamps: LampInstance[];  // as today
  cheeseSpots: Spot[]; mouseHoles: Spot[];
  seekerSpawn: { pos: Vec3; yaw: number }; hiderSpawns: Vec3[];
  hides: { pos: Vec3; zone: ZoneId; quality: "obvious" | "clever" | "risky" }[];  // validator + bots + docs
  nav: { nodes: Record<string, Vec3>; edges: [string, string, NavEdgeType, gate?: "M" | "L"][] };
}
export function compileLevel(def: LevelDef, tier: TierId): GameMap; // boxes include closed gates
```

- `compileLevel` generates walls with door gaps and lintels, floors and ceilings with stair
  holes, step boxes, table legs and tops, shelves with backs, raised bodies with legs, and the
  closed gates of the tier. It returns the same `GameMap` the engine uses today plus `tier`.
- The `layout/level-layout.json` in this change is v0 of that data (same field names where
  possible) and is replaced by the TypeScript module during implementation.
- Tags: `soft` (art-only decor with no collider, such as rugs, cushions on the floor, cables);
  `noLos` (blocks movement but not sight, such as glass panes, if the engine adds it later; not
  used in v0); `perch` and `step` feed the validator and bots.
- The art change reads `zones[].ambience`, `furniture[].artKey`, `tags.landmark`, lamp
  positions and opening kinds. It never changes footprints, heights or positions; if a model
  needs a different footprint, the art worker asks for a layout change.

### D11. What the art must respect (only what gameplay needs)

- Visual silhouettes match colliders within ±5 cm; nothing that looks solid lacks a collider,
  and nothing invisible blocks (except gates, which render as closed doors).
- Mouse-only gaps, slots and chutes must read as openings from 3 m away (dark mouth, a few
  crumbs); gates must read as closed.
- Disguise props in the level look identical to the disguise models (same kind, same size).
- Hiding-spot readability: under-furniture spaces stay dark but not black (the flaw must be
  visible to a seeker who looks).
Lighting moods, palettes and style are the art change's decisions.

### D12. Performance

- Collision and line of sight iterate over all boxes today. With ~700 boxes (budget 1,500), the
  shared module adds a uniform grid broadphase (2 m cells, per floor band) built once per
  compiled map. Target: no more than 64 boxes tested per walker substep and per sweep segment
  on average (unit-tested counts), and the server sweep stays under 0.2 ms.
- Gray-box rendering merges static boxes per material and floor into a few meshes.
- Budget: at most 1,500 collider boxes per compiled tier (validator check).

## Risks / Trade-offs

- [Bigger house makes the seeker too weak at 8-10 players] → tiers, two-hole cheese pressure,
  long sightlines; the D19 seeking times and the tier thresholds are tuned at the playtest.
- [Rich clutter hurts phone frame rate] → collider budget, merged gray-box meshes now; the art
  change owns instancing and LOD.
- [Validator false positives or slowness] → 0.25 m sampling, cached seeker positions per
  room, runs only on level changes in CI.
- [Mouse-only gaps feel fiddly on phones] → 0.40-0.44 m width with 0.8 m funnels; playtest on
  a phone before art.
- [Players get lost in a bigger house] → strong landmarks per room (marked ★), distinct room
  themes and the tier gates keep small rounds compact. A minimap is out of scope.
- [Hiding spot quality drifts during art dressing] → footprints are frozen by the layout file;
  the validator runs on the dressed level too.

## Migration Plan

1. Owner approves this layout (and the open questions in the proposal).
2. Implement behind the map version: build `LevelDef` + compiler + validator with the new map,
   keep the MVP map until the new one passes the validator and a gray-box playtest.
3. Switch the default map to version 2; bump the map version in the protocol so old clients
   reload. Rollback: switch back to version 1 (kept for one release).
4. The art change dresses version 2.

## Open Questions

See proposal: tiers, route rule, garden tier. None blocks writing the implementation tasks.
