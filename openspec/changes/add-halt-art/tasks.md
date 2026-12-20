# Tasks

## 1. Models and pack

- [x] 1.1 Generated models for every tier S art id of the halt at its collider size, and the ceiling lamps; catalog entries; verify `assets:check`, `assets:rebuild-check` and `size:check`
- [x] 1.2 Level art checks on the dressed halt (bounds against the union of colliders, decor, gaps on every nav move, false openings, sightlines at Low, Medium and High); verify `test/scripts/halt-art.test.ts` (needs the zone neighbour pairs of `add-halt-s-tier`)

## 2. Scene

- [x] 2.1 Night preset by zone mood, lamps by art id (`mount: "ceiling"`), wall and ceiling materials per zone; verify a unit test of the mood and material choice and the screenshots per area
- [x] 2.2 Mouse gaps cut out of the wall art; verify the arch test and `assets:check-level` on the house
- [x] 2.3 The belt's scrolling surface at the surface velocity; verify a unit test of the offset over time
- [x] 2.4 `LEVELS.halt.dressed` true; verify the level registry tests
- [x] 2.5 Open doors folded against the wall in the art (`doorArt`); verify the gap check on the halt and the house

- [x] 2.6 Review fixes (Astra, PR #25 at 3895864): the door prank swings away from the wall (`doorPrankYaw`), point lights capped at one per zone and four active with prank dimming, hangers to the ceiling; verify `test/shared/door-art.test.ts` (every open door on both maps, both wall axes, through the whole swing) and the point-light tests in `test/client/moods.test.ts`

- [x] 2.7 Owner decisions of 2026-12-20: the stove flue pipe (`halt/stove-flue`, on the flue collider of `add-halt-s-tier`) and the station hall lamp (`lamp/halt-hall`, a brass gasolier); verify `test/scripts/halt-art.test.ts`

## 3. Review

- [x] 3.1 Screenshots of each area at mouse and seeker height in the PR, including views through the ticket hatch and the kitchen pass and a cat against the dark platform backdrop; Low, Medium and High phone measurements with the raw file
- [ ] 3.2 Astra review
