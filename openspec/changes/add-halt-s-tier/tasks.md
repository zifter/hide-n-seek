# Tasks

Phase 2 of 5. Needs `add-map-choice` (phase 1). The concept and sketches are done here (group 0).

## 0. Concept and sketches

- [x] 0.1 Settings, recommendation, roadmap layout, art list and sketch model with assertions; verify `node openspec/changes/add-halt-s-tier/layout/gen-plan.mjs` exits 0 (no problems; every tier at least 25% spare unrounded, in the full plan and in the static fallback)
- [ ] 0.2 Astra review of the phased plan and the owner's approval of the setting and its working name; verify: the decision is recorded in design.md

## 1. Belt physics and checks

- [ ] 1.1 Surface velocity on supporting boxes in the shared walker, inherited by a walker that jumps or falls off until it lands; verify with physics tests: westward riding, eastward against the belt, walkways at normal speed, boarding by the step as a carrier, a jump on the belt
- [ ] 1.2 Belt state per walker (`off`, `on`, `launched` for up to 1,200 ms) from accepted positions, and credit for intervals starting `on` or `launched`; verify with shared-walker traces at 30 Hz and 100 ms uploads: stepping on and off, a full-speed jump on the belt through landing and a second jump (no correction), the same with depleted tolerance (no correction), a jump off onto the floor, a curved path across the belt end, a crossing with both endpoints off (no credit), a 500 ms gap while boarding (bounded), belt speed claimed off the belt (corrected)
- [ ] 1.3 Idle riders and dropped cheese carried to the belt end by the server, with the accepted position and time moved to the advanced point so resumed uploads cannot claim the interval again; traps refused on the belt; verify with engine tests including a resume after an advance
- [ ] 1.4 Belt-aware free-space walks and carries in the validator, the belt in the level hash and its physics in the stamp sources; verify with a broken fixture (a carry that is only within 10 m thanks to the belt is still measured walked) and the stamp test

## 2. Tier S blockout

- [ ] 2.1 `src/shared/level/halt.ts` tier S (zones, instances, 27 spots with the shelf's crate steps, 4 cheese, 2 holes, 12 hider spawns in two zones, nav graph, props), registered private; verify `npm run level:check -- --level halt --tiers S` green within the targets, twelve distinct hider spawns that each stand and get one hider each in a 10-player stress roster, and an eastbound cat path on each belt walkway in the compiled free space, with `stepWalker`, with bot navigation and with touch steering in phone emulation
- [ ] 2.2 `level:check --write --partial` for private maps (a stamp listing its tiers; bots and solo refuse unlisted tiers; public maps need all four); verify with script and Worker tests
- [ ] 2.3 The static-fallback check in the validator (no mechanism but belts required); verify with a broken fixture that needs a lift
- [ ] 2.4 Generated maps and metrics replace the sketches for S; verify `npm run level:docs -- --check`

## 3. Art, scene and budgets for S

- [ ] 3.1 The S art (D8) with night lighting, the belt arrows and the home cues; verify the art pack checks and `npm run size:check` (the halt pack within its budget)
- [ ] 3.2 A private stress harness forcing tier S with 10 players for 180 s; phone budget on the Galaxy A52 and the iPhone 11 under it (dressed S); verify the report: 30 fps median or more, fewer than 5% of frames over 50 ms, no stall over 200 ms, memory recorded
- [ ] 3.3 Server and CI budgets; verify the full-loop benchmark on the halt S (onTick p99 under 12 ms) and the CI log (the halt S job under 60 minutes)
- [ ] 3.4 Playtest S with bots and friends; notes in `docs/playtest.md`; verify: the notes cover camping the corridor, reading the way home on a phone, and the belt

## Workflow follow-up

- Archive after merge. The halt stays private.
