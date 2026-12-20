# Design: Redesign the house level

## Context

- The runtime map is a list of axis-aligned boxes shared by client collision, the client net
  preview and server line of sight (`add-playable-mvp` design D7). That stays: boxes remain the
  gameplay source of truth, and art is visual only.
- Bodies and movement (shared constants): mouse radius 0.16 m, height 0.36 m; seeker radius
  0.25 m, height 1.0 m. **There is no crouching** (owner decision of 2026-12-19, change
  `remove-crouch`): the crouched heights below in this design (0.22 m mouse, 0.6 m seeker, chest
  0.42 m), the `crouch` nav move and the crouch notes in `zones.md`, `layout/` and `maps/` are
  historical. The validator now rejects `crouch` moves and checks every spot at full height; the
  full house layout must be re-checked against it when it is built. Both walk at 3.0 m/s
  and jump with 4.6 m/s against 15 m/s² (apex about 0.70 m), with a 0.3 m automatic step-up.
  Carriers move at 75% and cannot jump; disguised hiders move at 40% with the mouse body and
  no jump, and the net tests the prop box instead of the mouse capsule.
- Net: reach 1.8 m (+0.3 m), 90° (+20°), sample points between 0.2 m below and 1.0 m above the
  seeker's feet, clear line of sight from the chest (70% of body height: 0.70 m standing,
  0.42 m crouched).
- Seeking lasts 100-210 s by player count (D19 of `add-playable-mvp`). Hiding lasts 30 s.
- The house stays real-size (rooms about 2.8 m high); the mouse is tiny, so furniture is terrain.
- Sibling plans in PR #7: `add-solo-bots` (D4 executable level contract, D13 kitchen prototype)
  and `rich-house-art` (D4 dressing and validation, D7 prop variants, D11 kitchen prototype).
  This change owns the level data format they both read (D10).

Companion files in this change:
- `zones.md`: one sheet per zone.
- `layout/level-layout.json`: layout v1 in the D10 format (world-space positions throughout).
- `layout/gen-maps.mjs`: renders the SVGs and writes `layout/metrics.md`: structural checks, a
  grid router for carry routes from every legal exit, and the seeker's hide tour per tier.
- `maps/floor-0-cellar.svg`, `maps/floor-1-ground-garden.svg`, `maps/floor-2-upper.svg`,
  `maps/floor-3-attic.svg`.

## Goals / Non-Goals

**Goals:**
- Many times richer locations: density and height, not a bigger floor plan.
- Every hiding place is beatable by a seeker who searches well; every chase has a way out.
- Cheese runs that are tense but possible: exposed pickups, 10-40 m carries, two holes on
  different floors.
- Navigation that works on a phone: no pixel-precise jumps, wide landings, funnels into gaps.
- One data format that the engine, the validator, the art change and the bots all read.

**Non-Goals:**
- Visual style, lighting, models (art change). New mechanics such as climbing or physics.

## Decisions

### D1. Richness from density and height, not area

| | MVP gray box | This layout |
|---|---|---|
| Zones | 6 | 17 (14 rooms, garden, shed, 2-part cellar) |
| Floors | ground, attic | cellar, ground, upper, attic + garden |
| Furniture instances | ~45 boxes | 187 instances (~750 boxes compiled with walls and stairs) |
| Hiding spots designed | none listed | 72 (21 obvious, 32 clever, 19 risky) |
| Disguise props | 20 | 77 (mug 13, jar 28, slipper 9, book 15, cactus 12) |
| Doors / lamps / windows | 6 / 6 / 0 | 19 / 16 / 17 |
| Mouse-only passages | 0 | 9 (crack, floor slot, laundry chute, two-part chimney chase, pipe gap, vent, shed gap, two woodpile tunnels) |

The house footprint stays 20 x 14 m per floor; the garden is 28 x 14 m. Each room has three
height layers:
1. **Floor layer** (0-0.45 m): open floor, under-furniture spaces, baskets, sacks, rugs.
2. **Furniture layer** (0.45-1.0 m): chair seats, tables, counters, beds, sofa, washer.
3. **High layer** (1.0-1.35 m): open shelves, mantel, piano top, spice shelf. Always "risky":
   visible from across the room and reachable by the net only from a perch (D3).

### D2. Traversal budget (mobile-friendly)

- **Step** (≤ 0.30 m rise): no jump; carriers and disguised hiders can use it. Every carrier
  route and every exit from a drop zone uses steps, crouching and drops only.
- **Hop** (0.31-0.50 m rise): one jump with a large margin. Optional routes only.
- **Never required**: rises above 0.55 m or gaps wider than 0.8 m.
- **Landings** are at least 0.40 x 0.40 m (mouse diameter 0.32 m), including every level of a
  stepped stack (plant theatre, hat boxes, suitcases and flowerpots are 0.40-0.45 m deep per
  level).
- **Mouse-only gaps** are 0.40-0.44 m wide (the seeker's 0.50 m body does not fit) and have a
  flared mouth at least 0.8 m wide so walls slide a joystick player in.
- **One-way drops** (laundry chute, chimney chase, table edges) land on a step-level surface in
  a zone with at least two exits.
- Stairs: 0.2 m rise per step for house stairs, 0.3 m for the crate and attic stairs; every
  stair foot has a landing at least 0.8 m deep so both bodies can stand there.

### D3. Fairness: everything reachable is catchable

- **Clearance rule (0.20 / 0.45)**: the gap under furniture is either **≤ 0.20 m** (below the
  0.22 m crouched mouse, so nobody fits; the review found that the earlier 0.25 m limit let a
  crouched mouse in), or **≥ 0.45 m** (a crouched seeker's chest at 0.42 m sees under it and the
  net sweeps 2.1 m in). Gaps of 0.21-0.44 m are allowed only where no point under them is more
  than 0.6 m from an open edge (the shelf undersides along walls are 0.6 m deep).
- **Surface rule**: a standable surface at height h above the seeker's floor is catchable from
  that floor if h ≤ 0.65 m. Surfaces at 0.66-1.35 m need a **seeker perch** within 1.5 m (chair,
  stool, step, log basket, bench, counter, stove), reachable with hops of at most 0.5 m and with
  its top at least h − 0.65 m. Perches are red dots on the maps.
- **Reachability is generous**: a perfect jump plus the step-up reaches about 1.0 m above the
  current surface, and the physics lets a mouse stand on a 5 cm rail. Tops meant to be out of
  reach are more than 1.05 m above every neighbour (pantry shelves 1.35 → top 2.5 m; bookcases
  1.2 → 2.3 m; rain barrel, compost and woodpile 1.2 m; railings 1.1 m).
- **Depth rule**: no mouse-only space is deeper than 1.6 m from where the seeker can stand or
  crouch with line of sight (woodpile tunnels are 2.4 and 2.0 m long, open at both ends; attic
  eaves are 0.9 m deep).
- **Gates cannot be bypassed**: the main stair is enclosed by a full-height wall on its open side
  and the attic stair by a full-height wall on the landing side, so no hop from the cellar
  stair, a chair or a rail reaches a gated stair above its door.
- **Validator (implementation, CI)** uses exact geometry, not a coarse grid:
  - free space per floor and body is computed exactly: colliders are inflated by the body radius
    (Minkowski sum of a box and a disc), and the plane is split at every inflated box edge into
    cells, so a legal lane of any width (including 0.08 m lanes that a 0.25 m grid misses) is a
    cell that gets sampled (centre and corners inset by 1 mm);
  - hider samples cover every standable surface for three bodies: standing mouse, crouched
    mouse, and each disguise prop box (disguised hiders use the crouched capsule for movement and
    the prop box for the net); each sample must be caught by the shared `sweep()` from a reachable
    seeker sample (standing or crouched, on floors or perches);
  - every nav move is walked by a simulated body of each allowed kind with the shared physics
    (as in bots D4), and stair sides are probed with hops from every adjacent surface to prove
    that no gated or one-way volume is entered from the side;
  - carry routes are searched from every legal pickup position and every edge the carrier can
    drop from, to both holes, per tier, with the shared physics (D6).
- The planning router in `gen-maps.mjs` approximates the same checks on a 0.05 m grid; its
  numbers are in `layout/metrics.md`.

### D4. Play area scales with player count

| Tier | Players | Open zones | Spots | Seeker tour (walk + checks) | Seeking (decided) | Spare |
|---|---|---|---|---|---|---|
| S | 2-5 | ground floor + cellar | 39 | 102 m: 34 + 48 s | 120 s | 32% |
| M | 6-8 | + landing, bedroom, spare room | 49 | 156 m: 52 + 60 s | 150 s | 25% |
| L (attic round) | 9-10 | M + bathroom, sewing room, attic | 61 | 207 m: 69 + 75 s | 200 s | 28% |
| LG (garden round) | 9-10 | M + garden, shed | 60 | 211 m: 70 + 73 s | 200 s | 28% |

Standing re-run (2026-12-19, D16): without crouching the seeker cannot walk under the 0.7 m
tables, and the tours first came out at 116 / 160 / 206 / 241 m, under the 25% target at 6
players (24.7%) and at 9 players in a garden round (23%). The search times stay as approved; the
layout was changed instead (D16: a 0.4 m tea trolley that opens the dining room's west side and a
second landing-to-spare-room door that makes the upper floor a loop), and the tour planner tries
more orders, as a seeker planning a route would.

- **How the tour is measured** (`layout/metrics.md`): the seeker walks continuously on a 0.1 m
  grid (body radius 0.25 m, height 1.0 m; there is no crouching since `remove-crouch`) from the spawn to a real standing cell near
  each open hiding spot and on from that cell (within 1.0 m in the same room; 1.5 m for spots
  under or inside furniture, swept from the edge; 1.6 m for high spots, from a perch). Two orders
  are walked (nearest neighbour plus 2-opt, and a continuous greedy tour) and the shorter is
  used. Checking a spot costs 1.0 / 1.5 / 1.0 s (obvious / clever / risky). Target: at least 25%
  of the seeking time spare for revisits, chases and pranks.
- **Review fix**: the previous tour measured distances between approach sets as if the seeker
  could jump from one side of a set to the other, which shortened the tours to 63 / 85 / 153 m.
  Walked continuously they are 118 / 156 / 203-225 m, which left only 13% spare at 2-3 players
  and 10-17% at 9-10 players with the D19 table and the old single L tier.
- **Rebalance**:
  1. For 9-10 players the house no longer opens everything at once. Rounds alternate by round
     number between an **attic round** (L: bathroom, sewing room, attic) and a **garden round**
     (LG: garden and shed). Both wings get played and each round stays searchable.
  2. Seeking times (modifies the `round-lifecycle` requirement from `add-playable-mvp`
     D19; decided by the owner on 2026-12-19): one time per house size, **120 s for S (2-5
     players), 150 s for M (6-8) and 200 s for L and LG (9-10)** (was 100-210 s by player count).
     With D19 unchanged, the spare time would be 13-21% at 2-4 players, 23% at 6 and 24% at 9
     (garden round).
  3. The playtest matrix (task 7.1) checks the margins at 2, 4, 5, 6, 7, 8, 9 and 10 players.
     Tune tier boundaries first and seeking times second.
- **Gates** are named after the zone class behind them and open when the tier opens that class:
  `upper` (stair door at the main stair foot), `upper-west` (doors from the landing and bedroom to
  the bathroom and sewing room), `attic` (attic stair foot), `garden` (front, back and sunroom
  garden doors, sunroom vent, cellar bulkhead). They are solid closed doors.
- The server picks the tier when hiding starts (S, M, or L/LG alternating for 9-10 players),
  stores it in the round and sends it to clients; it never changes mid-round.
- Cheese placement, hider spawns and prop availability use only open zones. Both holes are in
  tier S zones. Cheese spots per tier: S 5, M 6, L 7, LG 7.
- Ghosts fly anywhere; pranks in closed zones are harmless.

### D5. Zones and flow (details in `zones.md`)

- **Ground floor hub-and-loop.** The hall is the hub (seeker spawn, front door, both stairs,
  doors to kitchen, mudroom and dining room). West loop: kitchen → pantry → mudroom → hall. East
  loop: kitchen → living → dining → hall, with the sunroom as a side loop through two doors. A
  mouse-only crack behind the dresser joins kitchen and living room.
- **Cellar**: boiler room and jam cellar joined by two arches; entries by the hall stair, the
  pantry floor slot with the crate stair (mouse, both ways, carrier-legal) and the garden
  bulkhead (tier L).
- **Upper floor**: landing → bedroom → spare room → landing (tier M), plus in tier L the sewing
  room and bathroom with the pipe gap and the one-way laundry chute to the mudroom. The chimney
  chase drops from the attic to the bedroom and from the bedroom to the living room.
- **Attic**: ridge corridor with clutter islands, mouse-only eaves. Exits: attic stair and the
  chimney chase (one-way).
- **Garden**: porch, vegetable beds, washing line, a modelled woodpile (four log blocks, two
  0.42 m tunnels under 0.45 m roofs), birdbath, apple tree and a shed with a door and a back gap.

Every zone has at least two hider exits; the hider nav graph is strongly connected in every tier.

### D6. Cheese spots and mouse holes

| # | Spot | Height | Tiers | Carry to sunroom / cellar hole (grid router, every pickup and exit) |
|---|---|---|---|---|
| C1 | kitchen counter by the stove | 0.90 m | all | 19.6 / 20.0 m |
| C2 | pantry flour sacks | 0.50 m | all | 21.9 / 18.3 m (20.1 / 18.3 in LG) |
| C3 | living-room hearth | 0.10 m | all | 14.2 / 22.3 m |
| C4 | kitchen table | 0.75 m | all | 17.5 / 16.7 m |
| C5 | coal bin, west corner of the boiler cellar | 0.60 m | all | 26.1 / 11.3 m |
| C6 | bedroom nightstand | 0.60 m | M, L, LG | 20.0 / 28.7 m |
| C7 | shed potting bench | 0.90 m | LG | 13.7 / 35.9 m |
| C8 | attic trunk | 0.50 m | L | 24.6 / 33.4 m |

- Holes: **sunroom** (foot of the plant theatre) and **jam cellar** (behind the jam shelves), on
  different floors, about 19-20 m from the seeker spawn.
- Rule: from every spot, the shortest carrier route to the nearest hole is 10-40 m in every tier
  where the spot is open, and both holes are reachable. The route starts at **any legal pickup
  position**: within the 0.7 m pickup range of the piece (3D, so also from the floor next to a
  low surface), then the carrier walks to any edge and drops. Carrier routes may crouch under
  furniture, step over surfaces up to 0.3 m (seed trays, laundry heap), pass mouse gaps and
  take one-way drops; the carrier may drop off any edge of the connected surface it picked the
  cheese from.
- Review fix: the dining-table spot was 8.4 m from the sunroom hole by the east route (door at
  (5, 3.6), past (7, 4) and over the 0.25 m seed trays), below the 10 m minimum. The old metric
  only followed the designed nav edges. The spot moved to the kitchen table, and the router now
  searches every exit geometrically.
- Second review fix: the router measured from the cheese centre and ignored the 0.7 m pickup
  range. A legal pickup at the east edge of the old coal bin gave 9.4 m to the cellar hole. The
  coal bin moved to the west corner of the boiler cellar (11.3 m), and all spots are now measured
  from every legal pickup position.
- The old "8 m straight line" rule is dropped because it ignores floors.

### D7. Spawns

- **Seeker**: hall, (-4.6, 0, 3.0), facing north; no disguise prop within 6 m (hall, mudroom
  and landing carry boots and wellies, which are not disguise kinds).
- **Hiders**: 12 distinct points, all in tier S zones (kitchen 3, pantry 1, mudroom 1, living 3,
  dining 1, sunroom 1, cellar 2).

### D8. Sightlines and chokepoints

Long views: front door → kitchen (13 m), kitchen → living room (18 m), dining → sunroom (10 m),
cellar axis (12 m), sewing room → bedroom (13 m), attic ridge (13 m), porch → shed (13 m), garden
east-west (27 m). Chokepoints (hall vestibule, kitchen door, living/dining arch, stair foot and
top, attic stair foot, cellar stair foot, shed door, porch steps) each have a mouse-only bypass
nearby. Windows (17) are art openings: collision stays solid and glass blocks the net.

### D9. Ghost prank objects

No new kinds. All 77 disguise props, 19 doors and 16 lamps are prank targets; every zone has at
least one door or lamp.

### D10. Level description format (aligned with PR #7)

One `LevelDef` module (`src/shared/level/`) is the source for the compiler, the validator,
`LevelAdapter` (bots) and the dresser (art). All positions are **world space** `[x, y, z]`
(the v0 layout mixed floor-relative hiding spots with world-space cheese spots; v1 normalizes
everything to world space). Footprints `rect` are world `[x0, z0, x1, z1]`; instance `y` ranges
are relative to the zone floor because they describe the furniture, not a position.

```ts
// src/shared/level/types.ts (proposal; names reconciled with add-solo-bots D4 and rich-house-art D4/D7)
export type ZoneId = string;            // replaces the six-name AreaName union: 17 ids, e.g. "kitchen", "cellar-west"
export type TierId = "S" | "M" | "L" | "LG";   // L = attic round, LG = garden round (9-10 players, alternating)
export type ZoneTier = "core" | "upper" | "upper-west" | "attic" | "garden";  // zone class; gates are named after it
export type Body = "mouse" | "seeker";
export type Move = "walk" | "crouch" | "jump" | "drop";
export type SpotTag = "under" | "behind" | "inside" | "high" | "dark" | "prop-cluster";

export interface LevelDef {
  id: string; version: number; formatVersion: 1;
  hash?: string;                         // sha256 of the canonical JSON without hash and stamp (generated)
  stamp?: string;                        // bots D4 contract stamp: level hash + physics hash + contract version (CI)
  floors: { id: FloorId; y: number; ceiling: number; roof?: Roof }[];
  tiers: { id: TierId; players: [number, number]; opens: ZoneTier[] }[];  // L and LG share 9-10 players
  zones: {
    id: ZoneId; floor: FloorId; tier: ZoneTier; name: { en: string; ru: string };
    rect: Rect;                          // 2D footprint used for walls
    bounds: { min: Vec3; max: Vec3 }[];  // disjoint 3D boxes (union); every node and spot lies in exactly one zone
    neighbours: ZoneId[];                // symmetric; doors, gaps, stairs, glass and stairwells
    mood: string;                        // lighting mood tag for the art change
  }[];
  instances: {                           // every placed furniture or clutter item
    id: string; zone: ZoneId;
    artId: string; variant: string;      // art D4/D7
    transform: { pos: Vec3; yaw: number; size: Vec3 };  // pos = bottom centre, world space
    solid: boolean;                      // false = decor only (no collider)
    colliders: "auto" | string[];        // compiled from shape, or explicit collider ids
    shape: "block" | "table" | "raised" | "shelves" | "steps" | "hang" | "bush";
    rect: Rect; y: [number, number]; levels?: number[]; ascend?: "+x" | "-x" | "+z" | "-z";
    tags?: ("landmark" | "perch" | "step" | "soft")[]; label?: string;
  }[];
  openings: { id: string; kind: "door" | "arch" | "mouseGap" | "floorSlot" | "chute" | "gate" | "window";
    floor: FloorId; wall?: "x" | "z"; at?: number; span?: [number, number]; rect?: Rect;
    gate?: ZoneTier; sill?: number; top?: number }[];  // a gate is open when the tier opens its zone class
  stairs: { id: string; floor: FloorId; rect: Rect; up: "N" | "S" | "E" | "W"; from: number; to: number; steps: number }[];
  props: { id: string; zone: ZoneId; kind: PropKind; artId: string; variant: string; pos: Vec3; yaw: number }[];
  lamps: { id: string; zone: ZoneId; pos: Vec3; artId: string }[];
  spots: {
    id: string; kind: "hide" | "cheese" | "hole" | "hiderSpawn" | "seekerSpawn";
    zone: ZoneId; pos: Vec3; node?: string; yaw?: number;
    tags?: SpotTag[]; exposure?: number; capacity?: 1 | 2 | 3;   // bots D4 (hides)
    quality?: "obvious" | "clever" | "risky";                     // design quality tier (hides)
    cover?: string[];                                              // instance ids that make the cover (art D4)
  }[];
  nav: {
    nodes: { id: string; pos: Vec3; zone: ZoneId }[];
    moves: { from: string; to: string; move: Move; bodies: Body[]; carrierOk: boolean; gate?: ZoneTier }[];  // directed
  };
}
export function compileLevel(def: LevelDef, tier: TierId): GameMap; // boxes include the tier's closed gates
```

- `GameMap.areas` becomes `zones` built from `bounds`; `AreaName` becomes `ZoneId`.
- Hiding spots are `spots` with `kind: "hide"`; each has its own nav node at the spot (well
  inside the 0.5 m that bots D4 requires), linked to the room's nav node by walk, crouch, jump
  or drop moves.
- The v1 layout keeps disguise props as clusters (`kind`, `n`, `variants`); the per-instance
  `props` list above (with `artId`, `variant` and 0.5 m spacing) is generated in task 2.1.
- Fields #7 must change to match (see also the PR description):
  - bots D4 `nav.edges` → `nav.moves` (directed; `from`, `to`, `move`, `bodies`, `carrierOk`,
    optional `gate`), and `nav.nodes` is a list of `{ id, pos, zone }`;
  - tiers are `S`, `M`, `L`, `LG`, and gates name a zone class, not a tier;
  - bots D4 `move` values: drop `climb` (there is no climbing mechanic; vertical routes are walk
    on steps, jump and drop);
  - bots D4 `carrier-ok` → `carrierOk`, `lighting mood` → `mood`, zone `bounds` is a list of
    boxes (the garden wraps around the shed; the cellar includes the bulkhead well);
  - bots D4 spots gain `kind`, `quality` and `cover`; `node` for hides is the spot's own node;
  - art D4 "items tagged as cover" → read `spots[].cover` (the link lives on the spot);
  - art D4 solid items: `solid` plus `colliders` (`"auto"` or ids); windows are `openings` with
    `kind: "window"`, `sill` and `top`; lamps are `lamps[]` with `artId`;
  - art D4 check 4 must skip segments through window openings (glass is visible to players but
    blocks the net by design);
  - art D7: props carry `artId` and a single `variant` per instance.

### D11. What the art must respect (only what gameplay needs)

- Silhouettes match colliders within ±5 cm; nothing that looks solid lacks a collider; nothing
  invisible blocks (except gates, which render as closed doors).
- Mouse-only gaps, slots and chutes read as openings from 3 m away; gates read as closed.
- Disguise props in the level look identical to the disguise models (art D7).
- Under-furniture spaces stay dark but not black.

### D12. Performance

- A uniform grid broadphase (2 m cells, per floor band) for collision and line of sight. Target:
  at most 64 boxes tested per walker substep and per sweep segment on average; server sweep under
  0.2 ms. Budget: at most 1,500 collider boxes per compiled tier.
- Gray-box rendering merges static boxes per material and floor.

### D13. Kitchen pilot first (shared with #7)

The first task group builds the kitchen as a vertical slice before any other room: the
`LevelDef` types, the compiler subset it needs, the broadphase, the kitchen data from this
layout, the exact-geometry validator on the kitchen (catchability for the three hider bodies,
carry routes, traversal rules), and a gray-box playtest of the kitchen. The same kitchen data
feeds the bots prototype (`add-solo-bots` D13) and the art prototype (`rich-house-art` D11). The
pilot measures compile time, validator time, box count and the cost of a sweep, and the estimate
for the rest of the level is revised at its gate.

### D14. Estimate

Level only, excluding art and bots (Astra's review: about 4-6 engineer-weeks):

| Group | Engineer-weeks |
|---|---|
| Kitchen pilot and vertical slice (types, compiler subset, broadphase, validator core, kitchen data, gray-box playtest) | 1.0-1.5 |
| Full compiler, tiers in the server and client, protocol version | 1.0 |
| Full validator (exact free space, three hider bodies, physics edge walk, stair-side probes, carry routes per tier, stamp) | 1.0-1.5 |
| Remaining floors built from the layout and fixed until the validator is green | 1.0-1.5 |
| Playtest matrix and tuning | 0.5-1.0 |
| **Total** | **4.5-6.5** |

### D15. Building the house in slices: ground floor east

After the kitchen pilot, the rooms are built as playable slices, each a `LevelDef` that passes
the full validator with the full-level limits (carry routes 10-40 m, props 6 m from the seeker
spawn). The first slice, `ground-east` (`src/shared/level/ground-east.ts`), is the kitchen, hall,
living room, dining room and sunroom: the hall is the seeker's hub, the east loop (kitchen,
living room, dining room, hall) and the sunroom side loop are complete, and the carry routes end
at the real sunroom hole. The room data lives in `grandma-house.ts` as the full level will use it;
the slice adds only what a partial house needs, each item marked "slice" in the data:

- doors to rooms that are not built yet (pantry, mudroom) and the garden-gated doors are closed,
  with a seal block behind each (the floor slab runs under the wall, so a mouse could otherwise
  stand outside the house behind a closed door's thin panel; the compiler must close gated doors
  the same way in task 2.2);
- the two stairs are solid stairwell blocks until the compiler builds stairs (task 2.2);
- a fourth cheese spot (the pilot's onion sack) and two more kitchen hider spawns.

The level is gray-box only (`LEVELS["ground-east"].dressed` is false): the client keeps the
collision boxes as placeholders until the art covers its rooms. The art needs list per room,
with the collider sizes the art must match, is generated from the data into `art-needs.md`, and
the top-down map of every room into `maps/rooms/` (`npm run level:docs`, checked in CI).

Validator findings fixed while building the slice (marked "east fix" in the data): nodes clear of
walls and furniture for the seeker body, routes to high spots over steps of at most 0.55 m (shoe
rack and umbrella stand to the console; music stack, bench and keys to the piano; footstool and
log basket to the mantel; a pouffe to the sideboard), the bookcase shelves at 0.3/0.8/1.2 (the top
stays more than 1.05 m above the last shelf, and the bottom shelf is a step), a 0.45 m step stool
as the seeker perch for the radio cabinet and the upper shelves, 0.45 m dining chairs (0.40 m
chairs left exactly the mouse's width between the legs), a 0.8 m tea trolley (the lower tray fits
a standing mouse), and, at the 3D artist's request, sofa legs and seat and back colliders for the
rocker and the armchair. One validator bug was fixed: a carrier step between neighbouring cells
less than 0.2 m apart and 0.15 m lower was never walked (the scripted walk counted as arrived), so
every low platform such as the 0.1 m hearth looked like a carrier trap.

### D16. Standing re-check of the layout (remove-crouch)

Crouching is removed (owner decision of 2026-12-19, change `remove-crouch`). The layout was
re-checked with the standing bodies by `npm run layout:audit` (`layout/standing-audit.md`): every
hiding spot of `level-layout.json` with the shared compiler, free space, physics and net sweep, one
floor at a time, plus every mouse position on the attic floor. Results and changes:

- under-furniture spots (kitchen and dining tables, console, sofa, boot bench, workbench, sinks,
  treadle machine, beds, wheelbarrow) are all caught by a standing seeker's net from their edges:
  the low samples of a mouse under a 0.45 m gap are visible from a 0.70 m chest. The 28 `crouch`
  moves are walks; no spot needed one;
- woodpile tunnels: under the 0.45 m roofs the net reached only about 0.4 m into each tunnel; the
  roofs are now 0.75 m, so the net sees along the whole tunnel from either end;
- attic: the seeker stands only where the roof is at least 1.0 m (z -5.9..3.9), and the net must
  reach the eaves from that line. The low pocket behind the attic-stair rail is boxed in (0.75 m
  block), the eave hide spot moved to the open east strip (z 5.4, reached from a new node), and
  the Christmas boxes, the book crate (1 m north) and the broken chairs (0.9 m south) moved off the
  eave line; the whole attic floor then has no uncaught position;
- the dining tablecloth hangs no lower than 0.6 m (an art constraint), and the spot is "under the
  dining table";
- the planning router (`gen-maps.mjs`) uses the standing bodies: carry routes are unchanged, the
  tours were longer (116 / 160 / 206 / 241 m), leaving 24.7% spare at 6 players and 23% at 9
  players in a garden round. The search times stay (owner, 2026-12-19); the layout shortens the
  tours instead: the dining-room tea trolley is 0.4 m deep against the wall (the 0.28 m gap beside
  the west chairs sent the seeker round the whole table, a 9-14 m detour), and a second door
  `d-landing-spare-s` joins the south end of the landing (past the stairwell) to the spare room by
  the dollhouse, so the upper floor is a loop with no walk back along the landing (the pram moved
  1.2 m north to keep that corner open). The planner also tries more orders (nearest neighbour
  from every first spot, 2-opt and Or-opt). Result: 102 / 156 / 207 / 211 m, spare 32% (S), 26%
  (6 players), 28% (9, both rounds); hide spots and qualities are unchanged and the carry routes
  are the same 11.3-35.9 m.
- the layout file keeps the living room's v1 colliders (the art set of `living-hall-art` was
  modelled and is checked against them); the east-fix colliders of the living room (rocker and
  armchair seats and backs, sofa legs, bookcase shelves, step stool, radiogram) live in the
  LevelDef, which is the source of truth, and reach the art through `art-needs.md` (art task 3.4).

Review fixes (Astra, PR #14 at ac1ae19): the audit counted every place a seeker body fits as a
net position, perches it cannot climb included, and tested only the samples around a spot. It now
uses only places the seeker reaches from the floor by walking and hops of at most 0.5 m (the
validator's rule) and always tests the exact hide position. That exposed the pantry top shelf
(1.35 m, with a 0.75 m step ladder the seeker cannot climb): the pantry shelves are 0.45/0.95 (top
2.2 m) with a 0.5 m step ladder as the perch, as in the LevelDef of the rest of tier S, and the
spot passes. The landing move from the south door to the landing centre ran into the stairwell
rail; it goes over a waypoint west of the rail end (`u_sw`). The whole-attic check now counts only
places a mouse reaches (rises of 1.0 m, gaps of 0.8 m) and nets only from reachable places: the
water tank top (1.2 m) was a jump from the rolled carpets that no seeker position nets, so the tank
is 1.5 m, out of reach.

Remaining audit failures are data slips that the port fixes per room, as the kitchen and the east
rooms did (spots a centimetre inside a wall, moves from the wrong node).

### D17. The full compiler and the rest of tier S

Decided by the owner (via the coordinator) on 2026-12-19: closed doors and gates are solid at the
full wall thickness, and the long `level:check` stays in CI, cached.

- **Stairs.** A stair compiles as `n` steps of equal rise, solid down to its foot floor. When the
  zones at both ends are open, the floor slabs of the upper floor and the ceiling slabs of the
  lower floor get a hole over the stair. When only its foot is open (the main stair while the
  landing is not built, or closed by the `upper` gate), it is a solid block up to the ceiling behind
  its closed gate (only inside its foot room: the bulkhead stair beyond its closed garden door is
  left out). The cellar stair foot has a 1.1 m rail on the hall floor across the stairwell
  end.
- **Floor slots and chutes** cut both slabs when the zones above and below are open. The pantry
  slot is the whole floor under the bottom shelf from z 1 to the shelf's end (0.6 x 1.4 m), so no
  lip of floor is left over the hole under the 0.42 m shelf.
- **Walls** reach past the ends of each run by the half thickness, so the outer corners are closed
  (an open 0.1 m square at each corner was standing room outside the house).
- **Closed doors and gates are solid at the full wall thickness** (0.2 m), with the lintel above,
  so no mouse can stand behind a thin panel and no line of sight passes. Gates off the zone walls
  (the stair-foot door, the attic hatch) compile the same way and open only when the tier opens
  their class and a zone of that class is built and open.
- **The attic roof** is stepped bands 0.1 m across the pitch, each at the lowest roof height over
  its width.
- **Zone bounds** of the cellar end 6 cm below the ground floor, so a point on the ground floor is
  in exactly one zone.
- **Validator**: a move between cells at different heights needs a clear path (a straight line
  from just above one surface to the other, or up, across and down over the higher one), and drops
  of more than 1.05 m connect only cells that share an edge. Before, the generous reach let a mouse
  drop through the kitchen floor onto the boiler top in the cellar and jump through walls; the
  catchability report now counts uncaught mouse positions per zone.
- **Rest of tier S** (pantry, mudroom, boiler and jam cellars; "S fix" in the data): pantry jar
  shelves 0.45/0.95 with a 0.5 m step ladder as seeker perch (the 0.42 m spaces of 0.45/0.9/1.35
  cannot be jumped into without crouching), jam shelves 0.28/0.8, the crate stair topping out
  0.15 m under the pantry floor (a flat disguise on a 0.3 m-deep top crate was out of the net's
  height range from both sides) with its hide spot under the slot, coal sacks 0.4 m deep (the
  corner was a carrier pen), flour sacks 0.2 m off the shelf (clearance), the wine rack to 2.3 m
  (its 1.6 m top was a jump from the bicycle that no seeker position nets), and four pantry jars
  (only four fit outside the 6 m spawn circle). Result in every tier: 339 boxes, 0 uncaught of
  9.8 M hider samples, carry routes 12.5-16.9 m to the nearest hole (counter 16.9, kitchen table
  13.6, hearth 16.8, flour sacks 15.1, coal bin 12.5) with both holes reachable from every pickup;
  `level:check` 8 minutes locally. The level `grandma-house` (`src/shared/level/house.ts`) replaces the
  `ground-east` slice.
- **CI**: `level:check` runs in its own job (60 min limit). On pull requests it is skipped when the
  hash of its inputs (every `src/shared` source, `scripts/level-check.ts`, the lock file and the
  Node version) matches a green run in the cache; on main it always runs in full.

### D18. The upper floor, tier M

The landing, bedroom and spare room (task 4.2) are in the `grandma-house` level; the bathroom,
sewing room, attic, garden and shed follow in task 4.3, so tiers L and LG compile to tier M until
then (their gates stay closed: a gate opens only when a zone of its class is built and open).

- **The main stair opens in tier M**: steps from the hall to the landing, with the stair-foot gate
  open and the hall ceiling and landing floor cut over it. In tier S it stays a block behind the
  closed gate. The landing has a rail along the stairwell and across its south end; the hall route
  to the stair foot runs along the south wall (`h_sw`).
- **The chimney chase** is a 0.44 x 0.5 m gap in the bedroom floor by the chest of drawers: a mouse
  drops into the living room beside the hearth (one way), the seeker does not fit. The nav move is
  walked with the shared physics in CI, and a test checks the landing point and that the climb
  back fails.
- **Ceilings fill up to the floor above.** The ground ceiling was a 5 cm slab with a 10 cm cavity
  under the upper floor; where no upper room is built (over the kitchen in tier M) its top was an
  open roof. The validator found mice up there, reached under the bottom of a closed door. Ceiling
  slabs now reach the next floor's level.
- **Validator**: the clear-path test between heights uses three slightly offset lines, so a path
  along the seam where a closed door panel meets the wall does not slip through; hider poses are
  generated per position (the tier M sample set did not fit in memory).
- **Ground floor zone bounds** end at 2.94 m (were 3), so a point on the upper floor is in one zone.
- **Data fixes** ("M fix"): waypoints around the stairwell rail and the attic stair wall, the
  bedroom route round the bed bench, a 0.45 m vanity stool, hat boxes of 0.29 m (0.3 m failed the
  step-up by rounding), dollhouse floors at 0.3/0.8 (0.37 m rooms cannot be entered without
  crouching), the pram by the east wall with a footstool beside it as the seeker's perch for its top, the toy box in front of the dollhouse as the seeker's perch for
  its upper room (a flat disguise at its back was hidden by the floor board from the floor), the
  fern hide under the stand, the chimney node beside the gap.
- **CI**: the `level` job runs as two parallel shards, tier S and tiers M/L/LG
  (`level:check --tiers`), each cached by the input hash (tier M alone takes 10 minutes locally).

### D19. The attic round and the garden round

The bathroom, sewing room and attic (tier L) and the garden and shed (tier LG) complete the
`grandma-house` level (task 4.3): all 17 zones, 72 hide spots and 8 cheese spots of the design.

- **Tiers**: L opens the `upper-west` doors (landing to bathroom and sewing room, sewing room to
  bedroom), the attic hatch and the attic stair (11 steps); LG opens the front, back and sunroom
  garden doors, the sunroom vent and the cellar bulkhead. The bulkhead stairwell belongs to the
  garden zone (so its door at the cellar wall joins two zones and opens with the garden gate), with
  cheek walls 0.6 m above the lawn.
- **One-way drops**: the laundry chute from the bathroom lands on the mudroom heap, and the
  attic chimney gap lands in the bedroom by the chest of drawers; both are walked with the shared
  physics, and tests check the landing points and that the climb back and the seeker fail.
- **Seeker spawn distance** for disguise props is measured in 3D: a prop a floor above or below
  the hall (the bathroom jars) is out of the seeker's first look; even so a third bath-salt jar was
  5.9 m away and the bathroom has two.
- **Data fixes** ("L fix"): the garden graph rebuilt with legs of at most about 6 m round the beds,
  gnomes, birdbath, woodpile and bulkhead (the layout's legs were up to 11 m); a 0.5 m tub; the
  bath-salt shelves open toward the WC (step and perch); 0.45 m bathroom stool and sewing chair;
  steps and blocks of 0.29 m instead of 0.3 m (suitcases, pot stack, book crate, yarn baskets, the
  attic stair as 11 steps), because a rise of exactly the 0.3 m step-up fails by rounding;
  shelves with 0.47-0.57 m spaces (sewing bookcase, shed seed shelves); nodes beside the chute and
  the chimney gap rather than over them; the yarn hide on a basket; waypoints round the ironing
  board; the rain barrel 1 m west (from the 0.6 m bulkhead cheek a mouse jumped onto its 1.2 m
  top); the garden bench 1 m west (from it a mouse jumped onto the 1.2 m hedge); the hedges 1.8 m (from the bench and the
  wheelbarrow their 1.2 m tops were jumps no seeker nets); a knee board along the south attic eave beyond z 5.5 (the last 0.3 m was at the edge of
  the net's reach); the shed pot stack 0.4 m south (the corner behind it was a carrier pen).
- **Decor placement** (review of PR #18): the validator checks, per tier, that each prop's whole
  footprint lies on the top face of one box at its base height and that the prop box clips no box,
  and that every lamp is at least 0.5 m from every prop and lamp (the 0.5 m decor spacing). The
  checks moved a garden cactus that overhung the pots, the bathroom and pantry jars that clipped
  shelf side panels by 1 cm, the sewing lamp from between its two jars, and the bedroom book from
  the bedside table (past its edge and 0.2 m from the bedside lamp) to the bed bench.
- **CI**: one `level` job per tier (S, M, L, LG), each cached by the input hash.

## Risks / Trade-offs

- [Bigger house makes the seeker too weak at 9-10 players] → alternating attic and garden
  rounds, two holes, sightlines, the decided seeking table; the playtest matrix tunes tier
  boundaries first and seeking times second.
- [Rich clutter hurts phone frame rate] → collider budget, merged gray-box meshes; the art
  change owns instancing and LOD.
- [Validator cost] → exact cell decomposition per floor, cached seeker reach per room, CI only.
- [Mouse-only gaps feel fiddly on phones] → width and funnels; phones in every playtest.
- [Players get lost] → landmarks per room, room themes, tier gates keep small rounds compact.
- [Format drift with #7] → one types module, field list above, both PRs reference D10.

## Migration Plan

1. Owner approved this layout and the open questions on 2026-12-19 (see the proposal).
2. Kitchen pilot (D13), gated by measurements.
3. Build the rest behind map version 2; keep the MVP map until version 2 passes the validator
   and the playtest matrix.
4. Switch the default map; bump the protocol map version. Rollback: switch back to version 1.
   The switch is made by `default-grandma-house` (owner decision of 2026-12-20): every room plays
   this house; no protocol bump was needed, the room view names the level.

## Open Questions

None. The owner decided the tiers, the route rule and the seeking times on 2026-12-19 (see the
proposal); after `remove-crouch` the layout keeps the 25% spare with those times (D16).
