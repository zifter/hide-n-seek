# Tasks

## 0. Approval

- [ ] 0.1 Astra reviews the plan (proposal, design, zones, specs, maps); verify review comments are resolved in the PR
- [ ] 0.2 Owner approves the layout and answers the open questions (tiers, route rule, garden tier); verify the answers are recorded in proposal.md and the PR is marked ready

## 1. Level data and compiler

- [ ] 1.1 Add `src/shared/level/types.ts` with `LevelDef` (design D10) and port `layout/level-layout.json` to `src/shared/level/grandma-house.ts`; verify `npm run typecheck` and a unit test that every furniture, opening, spot and nav node references an existing zone and floor
- [ ] 1.2 Implement `compileLevel(def, tier)` → `GameMap`: walls from zone rects with door gaps and lintels, floor and ceiling slabs with stair holes, stair steps, table legs and tops, shelves with backs, raised bodies with legs, the attic roof as stepped boxes, and closed gates for the tier; verify unit tests: wall gaps match openings, a mouse walks through every door and mouse gap, the seeker is stopped by every mouse gap, gates are solid only in tiers that close them, and compiled box counts per tier are at most 1,500
- [ ] 1.3 Keep `HOUSE` (map version 1) available behind a constant and add `MAP_VERSION = 2` to the protocol; verify existing map, physics and sweep tests still pass on version 1 and a protocol test rejects a version mismatch

## 2. Broadphase

- [ ] 2.1 Add a uniform-grid spatial index (2 m cells, per floor band) to the shared module and use it in `stepWalker`, `bodyBlocked`, `segmentBlocked` and `sweep()`; verify unit tests give identical results with and without the index on random samples, and a benchmark test reports at most 64 boxes tested per walker substep and per sweep segment on average for tier L

## 3. Level check (CI)

- [ ] 3.1 Add `npm run level:check` running these checks for every tier, wired into CI; verify it fails on a deliberately broken fixture for each check below and passes on the real level
- [ ] 3.2 Carrier routes: shortest no-jump route from each cheese spot to the nearest hole is 10-40 m and both holes are reachable; verify against the numbers in `layout/metrics.md` within 20%
- [ ] 3.3 Catchability: sample hider positions on every standable surface (0.25 m grid, including jump-reachable surfaces up to 1.0 m above a neighbour and thin rails) and find a seeker position (walk, steps, hops ≤ 0.5 m, standing or crouched) from which `sweep()` catches; verify a fixture with a 0.35 m-high deep gap fails and the real level passes
- [ ] 3.4 Clearance and reach rules: gaps of 0.26-0.44 m deeper than 0.6 m fail; tops meant to be unreachable are more than 1.05 m above every neighbour; verify fixtures
- [ ] 3.5 Traversal: carrier routes use rises ≤ 0.3 m; no designed route needs a rise > 0.55 m or a gap > 0.8 m; mouse gaps 0.40-0.44 m with ≥ 0.8 m mouths; landings ≥ 0.40 x 0.40 m; verify fixtures
- [ ] 3.6 Connectivity: hider graph strongly connected per tier, every zone has ≥ 2 hider exits, every drop lands where a carrier can walk out; verify a fixture with a dead-end pit fails
- [ ] 3.7 Props, spawns and counts: per-tier disguise counts (≥ 4 per kind in tier S, ≥ 9 per kind overall), props ≥ 0.5 m from decor and ≥ 6 m from the seeker spawn, ≥ 12 distinct hider spawns in tier S zones, ≥ 12 doors and lamps, ≥ 5 cheese spots per tier, every room with a landmark and ≥ 3 hiding spots; verify unit tests

## 4. Build the level

- [ ] 4.1 Ground floor and cellar (tier S) built from the layout; verify `level:check` passes for tier S and a two-browser gray-box session can reach every hiding spot listed for these zones in `zones.md`
- [ ] 4.2 Upper floor (tier M); verify `level:check` for tier M and the laundry chute and chimney chase land as designed
- [ ] 4.3 Attic, garden and shed (tier L); verify `level:check` for tier L
- [ ] 4.4 Gray-box readability until art lands: color boxes by height band (step, hop, needs a step, out of reach), mark mouse gaps and gates; verify on desktop and in mobile emulation that the bands are distinguishable

## 5. Tiers in the game

- [ ] 5.1 Pick the tier at the hiding-phase start from the number of players in the round, store it in the round and include it in round state; verify DO tests for 2, 4, 5, 7, 8 and 10 players and for a join mid-round that keeps the tier
- [ ] 5.2 Clients compile the map for the received tier (gates closed), and the server uses the same compiled map for movement checks, sweeps and cheese line of sight; verify a DO test where a move through a closed gate is corrected and a swing through a closed gate misses
- [ ] 5.3 Cheese placement and hider spawn assignment use only open zones; verify seeded tests that tier S rounds never place cheese upstairs or outdoors

## 6. Playtest and handoff

- [ ] 6.1 Extend `docs/playtest.md` with level checks: time to reach each zone from the spawn, cheese runs per spot, hiding spots that were never found or always found, gaps that felt fiddly on a phone, tier sizes per player count; verify the checklist is reviewed by the owner
- [ ] 6.2 Run a gray-box playtest with at least 4 players including one phone, record findings and tune tier thresholds or layout in this change; verify findings are listed in the PR
- [ ] 6.3 Hand the compiled zone, furniture `artKey` and landmark list to the `rich-house-art` change; verify the art worker confirms the file is the source of footprints
- [ ] 6.4 No production deploy without the owner's explicit approval in the `production` environment; verify the deploy job waits for approval
