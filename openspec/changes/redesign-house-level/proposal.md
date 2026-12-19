# Proposal: Redesign the house level

## Why

The playable MVP ships one gray-box "grandma's house": six areas, about 45 furniture boxes and
20 disguise props spread over a 20 x 16 m two-floor shell plus a garden. The owner's verdict
after the first sessions: the map looks terrible and the locations must be many times richer.
The problem is mostly level design, not only art: rooms are big empty boxes, there are few
places to hide, almost no vertical play, long dead walks, and nothing that makes a mouse feel
small in a huge house.

This change replaces the gray-box layout with a designed level at mouse scale: a dense,
three-layer house (floor, furniture tops, shelves) with nine themed areas plus a garden and a
shed, loops instead of dead ends, mouse-only shortcuts, fair hiding spots that the net can
always reach, and a play area that grows with the number of players. It is a plan: the owner
approves the layout before implementation starts.

## What Changes

- **New layout** (`layout/level-layout.json`, four SVG floor plans under `maps/`): cellar
  (boiler room + jam cellar), ground floor (kitchen, pantry, mudroom, hall with two stairs,
  living room, dining room, sunroom), upper floor (landing, bathroom, sewing room, bedroom,
  spare room with a dollhouse), attic under the roof, and a garden with a shed. 17 zones,
  187 furniture instances (about 750 collider boxes after compilation, budget 1,500), 72 hiding
  spots in three quality tiers, 77 disguise props, 19 doors, 16 lamps and 17 windows.
- **Play area scales with player count**: tier S (2-5 players) opens the ground floor and the
  cellar; tier M (6-8) adds the landing, bedroom and spare room; at 9-10 players rounds alternate
  between an attic round (L: adds bathroom, sewing room, attic) and a garden round (LG: adds the
  garden and shed). Closed areas are behind solid gates, and gated stairs are enclosed. The tier
  is fixed at round start.
- **Seeking times (decided, modifies `round-lifecycle`)**: 120 s for 2-4 players (was
  100/100/110), 150 s for 6 (was 145), 200 s for 9 (was 195), others unchanged, so that a seeker
  who walks continuously to every open hiding spot still keeps 26-36% of the time.
- **Fairness and traversal rules** the level must pass, checked by an automated level
  validator in CI that uses exact geometry and the shared physics: everything a standing,
  crouched or disguised hider can reach is catchable by the net from somewhere the seeker can
  stand; under-furniture gaps are either at most 0.20 m (below the 0.22 m crouched mouse) or at
  least 0.45 m (a crouched seeker sweeps under them); mouse-only gaps are 0.40-0.44 m wide; carrier routes need no
  jumps; required hops are at most 0.5 m; no area traps a hider.
- **Cheese and holes**: 8 cheese spots in exposed but varied places (counter, flour sacks,
  hearth, kitchen table, coal bin, nightstand, potting bench, attic trunk) and 2 mouse holes
  (sunroom and jam cellar) on different floors. The old "8 m straight line" rule is replaced by
  a carrier-route rule (10-40 m to the nearest hole from every legal exit), which is what
  actually matters across floors.
- **Level description format**: a versioned `LevelDef` with world-space positions, aligned with
  the bots contract (`add-solo-bots` D4) and the art dressing (`rich-house-art` D4/D7): disjoint
  3D zones with neighbours and mood, furniture instances with art id, variant, transform and
  collider links, windows, lamps, spots with tags, exposure, capacity, cover and node, and a
  directed nav graph with bodies and a carrier flag. It compiles into the runtime `GameMap`.
- **Kitchen pilot first**: the kitchen is built end to end (types, compiler subset, broadphase,
  validator, playtest) together with the #7 bots and art prototypes before any other room.
- **Estimate**: about 4.5-6.5 engineer-weeks for the level alone (design D14), revised at the
  kitchen pilot gate.
- **Spatial index** for collision and line of sight, because the box count grows by an order
  of magnitude.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `game-map`: the house layout, play-area tiers, fairness and traversal rules, cheese spot and
  mouse hole rules, props and interactive object counts, spawn points, and the level
  description format.
- `round-lifecycle`: seeking-phase lengths at 2-4, 6 and 9 players.

## Impact

- Code (implementation phase, after approval): `src/shared/map.ts` becomes a compiler from a
  new `src/shared/level/` data module; `physics.ts` and `los.ts` get a uniform-grid broadphase;
  the room server picks the tier at round start and sends it with the round; the client applies
  the same gates. A `level:check` validator runs in CI.
- Protocol: the round state gains the tier id; the map version goes from 1 to 2.
- Performance: more boxes for collision, line of sight and rendering. The broadphase keeps
  per-frame collision and per-swing line of sight cost close to today's; gray-box meshes are
  merged per material.
- Balance: the seeking-length table (design D19 of `add-playable-mvp`) stays; tiers keep the
  search area proportional to the number of hiders. Both are tuned at the playtest.
- No change to rules of catching, disguise, cheese carrying, pranks or the economy.
- OpenSpec: the `game-map` delta modifies requirements introduced by `add-playable-mvp`, so
  that change must be archived (its code is merged) before this one is archived.

## Out of scope

- Art: models, materials, textures, lighting, decals, sound and the visual style. The
  `rich-house-art` change owns them. This change only fixes footprints, heights and the few
  visual requirements that gameplay depends on (see design D11).
- Solo bots and their AI (`add-solo-bots`); this change only provides a nav graph they may use.
- New mechanics: climbing, physics, destructible or movable furniture, new prank kinds, new
  disguise kinds, water, weather, day/night.
- More than one map, map selection or a level editor.
- Production deploys; any deploy waits for the owner's approval.

## Owner decisions (2026-12-19)

The owner approved the plans of PR #7 (`add-solo-bots`, `rich-house-art`) and PR #8 (this change)
with all their decisions:
- tiers S 2-5, M 6-8, and L (attic round) and LG (garden round) alternating at 9-10 players;
- the carrier route rule: 10-40 m from every legal pickup position to the nearest hole, replacing
  the straight-line 8 m rule;
- seeking times 120 s at 2-4 players, 150 s at 6 and 200 s at 9 (other counts unchanged);
- the phone budgets and difficulty tables as planned in `rich-house-art` and `add-solo-bots`;
- the seeker is a big ginger cat in a nightcap with a butterfly net; the player color is on the
  mouse's scarf and backpack; bots have cute mouse names and do not seek by default in rooms with
  friends.
