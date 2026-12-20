# Tasks

## 0. Approval

- [ ] 0.1 Astra re-reviews the reworked plan (D3, D4, D6, D10, D13, D14, metrics, continuous tours, pickup range); verify every review point is answered in the PR description
- [x] 0.2 Owner approves the layout and answers the open questions (tiers, route rule, garden tier); verify the answers are recorded in proposal.md and the PR is marked ready

## 1. Kitchen pilot and vertical slice (shared with `add-solo-bots` group 1 and `rich-house-art` group 1)

- [x] 1.1 Add `src/shared/level/types.ts` with `LevelDef` exactly as in design D10, agreed with the #7 owners; verify `npm run typecheck`, and that `LevelAdapter` (bots) and the dresser (art) compile against the same types
  - Done: `src/shared/level/types.ts`; the bots `LevelAdapter`, the compiler, the validator, the asset build and the client dresser compile against it (`npm run typecheck`).
- [x] 1.2 Port the kitchen zone (instances, openings, spots, nav, props expanded to per-instance `artId`/`variant` with 0.5 m spacing) from `layout/level-layout.json` to `src/shared/level/grandma-house.ts`; verify a unit test that ids resolve, positions are world space, every node and spot is in exactly one zone, and neighbours are symmetric
  - Done: `src/shared/level/grandma-house.ts` (kitchen) and `kitchen-pilot.ts` (the standalone pilot with its documented additions); `test/shared/level/kitchen.test.ts`. Validator-driven data fixes are marked "pilot fix" in the data.
- [x] 1.3 Implement the compiler subset the kitchen needs (walls with door gaps and lintels, mouse gaps, tables, shelves, raised bodies, steps, hanging items) and the uniform-grid broadphase; verify unit tests that broadphase and brute-force results are identical on random samples, and record compile time, box count and average boxes tested per substep and per sweep segment
  - Done: `compile.ts`, `broadphase.ts` (used by `stepWalker` and line of sight); `test/shared/level/compile.test.ts`. Kitchen: 64 boxes, compile 0.2-0.7 ms, 12.1 boxes tested per walker substep and 18.0 per sweep segment (brute force: 64).
- [x] 1.4 Implement the validator core on the kitchen: exact free-space cells per body (inflated colliders split at every edge), catchability for standing, crouched and disguised hider bodies with the shared `sweep()`, the clearance rule (0.20 / 0.45 m), carry routes from every pickup and drop edge with the shared physics, traversal budget; verify fixtures that fail for a 0.22 m gap under a 0.25 m shelf, a 0.08 m lane behind a sack, a hiding spot inside a solid block, and a carry route shorter than 10 m
  - Done: `freespace.ts`, `validate.ts`, `npm run level:check` in CI; fixtures in `test/shared/level/validate.test.ts` (0.22 m gap, 0.08 m lane, spot inside a block, carry route under 10 m, plus the icebox finding and the traversal budget).
  - Review fixes (Astra, b281f9c): carry routes use only carrier moves a simulated carrier completes (no gap bridging), searched backwards from each hole; every legal pickup is checked on its own (4.8-11.4 m in the kitchen) and every cell a carrier can reach from a pickup must still reach a hole. Catchability sweeps every disguise pose (all cell samples at yaws every 45 degrees: 248k hider samples, 6.3 s). Regression fixtures: a pickup in a pen a carrier cannot leave, a drop across a 0.6 m gap, and the pose sweep.
  - Re-review fixes (Astra, 638ceed): hider samples are deduplicated on exact coordinates only (1 mm corners on either side of an occlusion edge are distinct; kitchen: 590k samples, rules 16.4 s), with a fixture whose only miss is a corner 1 mm behind an occlusion edge; every pickup and every reachable drop is checked against every hole, with a fixture where floor pickups cannot reach an upper hole.
- [ ] 1.5 Gray-box kitchen playtest with 2 desktop players and 1 phone, plus the bots kitchen prototype on the same data; verify findings, timings and the revised estimate for groups 2-7 are posted at the pilot gate, and nothing after group 1 starts before the owner and coordinator accept them
  - Pilot status: the bots kitchen prototype runs on the same data (add-solo-bots group 1) and the measurements and the revised estimate are in the pilot PR. The human gray-box playtest with 2 desktop players and 1 phone is not done yet (checklist in `docs/playtest.md`); the gate needs the owner and coordinator.

## 2. Level data and compiler

- [ ] 2.1 Port the remaining zones from the layout, with props expanded per instance. The layout (`layout/level-layout.json`, `zones.md`, `maps/`) predates `remove-crouch`: it has 28 `crouch` moves and spots planned for a crouched mouse and a crouched seeker, so before porting each zone, revalidate it standing (every crouch move becomes a walk only if a 0.36 m mouse fits, otherwise the spot or route is redesigned; under-furniture spots are re-checked for a standing seeker's net) and record the changes; verify the same structural tests as 1.2 on the whole level, `level:check` green with no `crouch` moves and the contract stamp (level hash + physics hash + contract version) generated and checked in CI
  - Standing re-check done for the whole layout (D16, `npm run layout:audit`, `layout/standing-audit.md`): the 28 crouch moves are walks, the woodpile tunnel roofs are 0.75 m, the attic eaves are reachable by the net from the 1.0 m roof line (boxed pocket behind the stair rail, eave spot moved east, three clutter items moved), the hall, living room, dining room and sunroom are ported (4.1), and the seeker tours keep at least 25% spare with the approved search times (0.4 m tea trolley, second landing-to-spare-room door; spare 32 / 26 / 28 / 28% for S / M at 6 / L / LG at 9, tours 102 / 156 / 207 / 211 m).
- [x] 2.2 Complete `compileLevel(def, tier)`: floors and ceilings with stair holes, stair steps, enclosed stairs, the attic roof as stepped boxes, closed gates per tier; verify unit tests: a mouse walks through every door and mouse gap, the seeker is stopped by every mouse gap, gates are solid only in tiers that close them, compiled boxes per tier are at most 1,500
  - Done (design D17): stair steps with holes in the floor and ceiling slabs between floors, stairs boxed in behind a closed gate while the floor above is closed, floor slots and chutes cut through both slabs, closed doors and gates (on zone walls and off them) solid at the full wall thickness, gates opened per tier only when a zone of their class is built and open, the attic roof as 0.1 m stepped bands; `test/shared/level/compile-full.test.ts` (a mouse through every open door, arch and mouse gap and the seeker stopped at the gap, gates solid only in the tiers that close them, no line of sight or standing room behind a closed door, the roof bands, at most 1,500 boxes per tier: 340 in tier S).
- [ ] 2.3 Replace the six-name `AreaName` with `ZoneId` and `GameMap.areas` with zones built from `bounds`; keep map version 1 available and add `MAP_VERSION = 2` to the protocol; verify existing map, physics and sweep tests pass on version 1 and a protocol test rejects a version mismatch

## 3. Validator (CI, `npm run level:check`)

- [ ] 3.1 Catchability over the whole level per tier for the three hider bodies, including jump-reachable surfaces up to 1.0 m above a neighbour and thin rails; verify it passes on the level and fails on a deliberately broken fixture per rule
- [ ] 3.2 Physics edge walk of every nav move for each allowed body (bots D4) and stair-side probes: hops from every surface adjacent to a stair or gate must not enter a gated or one-way volume; verify a fixture with an open stair side fails
- [ ] 3.3 Carry routes per tier from every legal pickup position within the 0.7 m pickup range and every drop edge to both holes, 10-40 m to the nearest; verify the results are within 20% of `layout/metrics.md` or the layout is updated (`metrics.md` was computed with a crouched 0.22 m carrier and a crouched 0.6 m seeker before `remove-crouch`: regenerate it with the standing bodies before comparing)
- [ ] 3.4 Clearance, reach and traversal rules (0.20 / 0.45 m gaps, tops more than 1.05 m above neighbours, rises and gaps, 0.40-0.44 m mouse gaps with 0.8 m mouths, 0.40 m landings, 0.8 m stair-foot landings); verify fixtures
- [ ] 3.5 Connectivity, counts and spacing: hider graph strongly connected per tier, ≥ 2 exits per zone, drops land where a carrier walks out, ≥ 4 props per kind in tier S and ≥ 9 overall, props ≥ 0.5 m apart and ≥ 6 m from the seeker spawn, ≥ 12 hider spawns in tier S zones, ≥ 12 doors and lamps, ≥ 5 cheese spots per tier, every room with a landmark and ≥ 3 hiding spots; verify unit tests

## 4. Build the level

- [x] 4.1 Rest of the ground floor and the cellar (tier S); verify `level:check` for tier S
  - Ground floor east done (D15): the `ground-east` slice (kitchen, hall, living room, dining room, sunroom) with nav moves, 18 new hide spots, the hearth cheese spot, the sunroom hole and carry routes of 16.8-27.6 m to the nearest hole (worst pickup 18.4-28.7 m), green in `level:check` for S, M, L and LG with the full-level limits and its own stamp; `test/shared/level/ground-east.test.ts`; art needs list `art-needs.md` and room maps `maps/rooms/*.svg` generated by `npm run level:docs` (checked in CI). Gray-box only until the art covers it.
  - Rest of tier S done (D17): pantry, mudroom, boiler cellar and jam cellar with the hall and crate stairs and the pantry slot; the level `grandma-house` (`src/shared/level/house.ts`) replaces the `ground-east` slice and passes `level:check` in every tier with the full-level limits; `test/shared/level/house.test.ts`.
- [x] 4.2 Landing, bedroom and spare room (tier M); verify `level:check` for tier M and the chimney chase lands as designed
  - Done (D18): the landing, bedroom and spare room in `grandma-house`, the main stair opening in tier M, the chimney chase (a test drops a mouse from the bedroom to the living room, the climb back and the seeker fail); `level:check` green in every tier (tier M: 465 boxes, 0 uncaught of 11.7 M hider samples, carry 12.5-21.0 m to the nearest hole, the bedroom nightstand 21.0 m); L and LG compile to M until task 4.3.
  - Also from task 5.2: the client recompiles the map when the round's tier changes (it kept the lobby's tier S map in a tier M round).
- [x] 4.3 Bathroom, sewing room and attic (tier L) and the garden and shed (tier LG); verify `level:check` for both and that the laundry chute lands on the heap
  - Done (D19): all 17 zones in `grandma-house`; `level:check` green in every tier (L 712 boxes, LG 549; carry to the nearest hole: attic trunk 25.4 m, shed bench 15.3 m; no uncaught hider positions); tests drop a mouse down the laundry chute onto the heap and down the attic chimney gap into the bedroom, and walk both bodies on the attic stair (L) and the bulkhead (LG). Decor placement checks (props on one surface, no clipping, lamps 0.5 m from decor) added after review.
- [ ] 4.4 Gray-box readability until art lands: color by height band, mark mouse gaps and gates; verify on desktop and in mobile emulation

## 5. Tiers in the game

- [ ] 5.1 Pick the tier at the hiding-phase start (S 2-5, M 6-8, and L/LG alternating by round number for 9-10 players), store it in the round and send it in round state; verify DO tests for 2, 5, 6, 8, 9 and 10 players, two consecutive 10-player rounds getting L then LG, and a join mid-round that keeps the tier
- [x] 5.4 Apply the seeking-time table from the `round-lifecycle` delta (120 s for S at 2-5 players, 150 s for M at 6-8, 200 s for L/LG at 9-10) (approved by the owner on 2026-12-19); verify the constants test and the round-lifecycle scenarios
  - Done in PR #15 (add-solo-bots): `ROUND.seekingMsBySize` and `seekingMsFor()` in `src/shared/constants.ts`; constants, rules, advance and round tests updated.
- [ ] 5.2 Clients compile the map for the received tier; the server uses the same compiled map for movement checks, sweeps and cheese line of sight; verify a DO test where a move through a closed gate is corrected and a swing through it misses
- [ ] 5.3 Cheese placement and hider spawns use only open zones; verify seeded tests that tier S rounds never place cheese upstairs or outdoors

## 6. Handoff

- [ ] 6.1 Hand the compiled zones, instance `artId`s, landmarks, windows, lamps and `spots[].cover` to `rich-house-art`, and the nav graph and spots to `add-solo-bots`; verify both owners confirm the stamp they pin

## 7. Playtest matrix and tuning

- [ ] 7.1 Run sessions at 2, 4, 5, 6, 7, 8, 9 and 10 players (attic and garden rounds at 9 and 10), each with at least one phone (bots may fill seats once `add-solo-bots` lands); record per session: seeker win rate, time to first and last catch, spots never found or always found, cheese runs per spot, gaps that felt fiddly on a phone, time the seeker spent walking versus searching; verify the results are in `docs/playtest.md` and compared with the tour table in `layout/metrics.md`
- [ ] 7.2 Tune tier boundaries first and the D19 seeking table only if needed; verify changes are recorded in this change before archiving
- [ ] 7.3 No production deploy without the owner's explicit approval in the `production` environment; verify the deploy job waits for approval
