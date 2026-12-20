# Tasks

Phase 2 of 5. Needs `add-map-choice` (phase 1). The concept and sketches are done here (group 0).

## 0. Concept and sketches

- [x] 0.1 Settings, recommendation, roadmap layout, art list and sketch model with assertions; verify `node openspec/changes/add-halt-s-tier/layout/gen-plan.mjs` exits 0 (no problems; every tier at least 25% spare unrounded, in the full plan and in the static fallback)
- [ ] 0.2 Astra review of the phased plan and the owner's approval of the setting and its working name; verify: the decision is recorded in design.md

## 1. Belt physics and checks

- [ ] 1.1 Surface velocity on supporting boxes in the shared walker; verify with physics tests: westward riding, eastward against the belt, walkways at normal speed, boarding by the step as a carrier
- [ ] 1.2 Belt credit in `checkMove` for the supported part of the interval only; verify with tests: full-speed ride accepted, belt speed off the belt corrected, boarding mid-interval, leaving by a jump, a 500 ms packet gap
- [ ] 1.3 Belt-aware free-space walks and carries in the validator, the belt in the level hash and its physics in the stamp sources; verify with a broken fixture (a carry that is only within 10 m thanks to the belt is still measured walked) and the stamp test

## 2. Tier S blockout

- [ ] 2.1 `src/shared/level/halt.ts` tier S (zones, instances, 26 spots, 4 cheese, 2 holes, nav graph, props), registered private; verify `npm run level:check -- --level halt --tiers S` green and the spare and carries within the targets
- [ ] 2.2 The static-fallback check in the validator (no mechanism but belts required); verify with a broken fixture that needs a lift
- [ ] 2.3 Generated maps and metrics replace the sketches for S; verify `npm run level:docs -- --check`

## 3. Art, scene and budgets for S

- [ ] 3.1 The S art (D8) with night lighting, the belt arrows and the home cues; verify the art pack checks and `npm run size:check` (the halt pack within its budget)
- [ ] 3.2 Phone budget on the Galaxy A52 and the iPhone 11 (10 players, 3 minutes, dressed S); verify the report: 30 fps median or more, fewer than 5% of frames over 50 ms, no stall over 200 ms, memory recorded
- [ ] 3.3 Server and CI budgets; verify the full-loop benchmark on the halt S (onTick p99 under 12 ms) and the CI log (the halt S job under 60 minutes)
- [ ] 3.4 Playtest S with bots and friends; notes in `docs/playtest.md`; verify: the notes cover camping the corridor, reading the way home on a phone, and the belt

## Workflow follow-up

- Archive after merge. The halt stays private.
