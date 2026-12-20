# Tasks

This change is a plan. Group 0 is the plan itself. Groups 1-6 are the work packages of design
D14; each becomes its own change (or PRs under this one, as the owner prefers) after approval.

## 0. Plan and approval

- [x] 0.1 Proposal, design (D1-D14), spec deltas and sketches (`maps/`, `layout/gen-plan.mjs`, `layout/metrics.md`; PNGs in `/Users/bob/nooks-media/second-map-plan/`); verify with `npx -y @fission-ai/openspec@2 validate --all --strict` and `node openspec/changes/add-map-choice-and-second-map/layout/gen-plan.mjs` (every tier spare at least 25%, every carry 10-40 m)
- [ ] 0.2 Astra review of the plan, including an explicit originality check (no layout, name or landmark taken from an existing game); verify: the review findings are answered in this change
- [ ] 0.3 Owner approval of the plan, the setting (the halt or another) and its working name; verify: the owner's decision is recorded in design.md

## 1. Map choice and the pipeline for several maps (programmer, UI; D1, D2)

- [ ] 1.1 Registry fields per map (`public`, name keys, `players`, tier table, `artPack`) and a per-map `tierForRound`; verify with unit tests for both maps' tier tables and the L/LG alternation
- [ ] 1.2 Room state `nextLevel` (a map id or `random`), `setLevel` for the host with validation (host only, public, player range), resolution at round start with the seeded RNG and the different-map preference, fallback to the default with a notice; verify with engine tests for each rejection, «Random» over two rounds, a restore between rounds and a host change
- [ ] 1.3 Solo creation accepts a public map in production; verify with Worker tests (public accepted, hidden refused, dev `?level=` unchanged)
- [ ] 1.4 Lobby picker for the host and read-only display for others, disabled maps with their player range, the map name in the round intro, the solo panel map control remembered on the device; verify with client tests and the UI Playwright specs, in both languages
- [ ] 1.5 `level:stamp` / `level:check --level <id>`, CI level job as a map × tier matrix with per-map cache keys; verify: a PR touching only one map runs only its jobs (CI log)
- [ ] 1.6 Art pack split (shared pack plus one pack per map), loading only the played map, per-map size budget; verify with `npm run size:check` and a network log of a first visit that downloads only the shared pack and the house pack

## 2. Mechanism engine (programmer; D7-D9)

- [ ] 2.1 `MechanismDef` in the level format, pure pose functions (schedule and trigger drives, 1 mm and 0.1° rounding), boxes per pose (translation, see-saw steps, turntable chain); verify with unit tests on poses at fixed times and on box continuity at every 5° of the turntable
- [ ] 2.2 Carry in `stepWalker` (support, rotation about the turntable centre, conveyor surface velocity), push-out for sideways parts, gated shafts; verify with physics tests: riding every mechanism kind ends at the expected stop, walking against the belt, no push into walls
- [ ] 2.3 Trigger state in the round (`mechs`), triggers (plate, lever, stand-on), cooldowns and telegraph-delayed starts, `mech` events and room-view state; verify with engine tests including a cold restore mid-cycle
- [ ] 2.4 `checkMove` credit for mechanism motion and the `on` field with mechanism-local positions in snapshots; verify with tests: a conveyor run and a lift ride raise no correction, a faked vertical jump does
- [ ] 2.5 Client prediction on mechanisms and rider interpolation in mechanism space; verify on a test level by recording rider positions at 200 ms simulated latency (no jumps larger than 5 cm frame to frame)
- [ ] 2.6 Validator: key poses, independence and clearance checks, regional free space, ride and use edges, the 4 s dwell rule, exits that do not need a mechanism, carries with rides; verify with one broken fixture per rule in `test/shared/level/validate.test.ts`
- [ ] 2.7 Bot nav `ride` and `use` moves, the planner's wait costs, driver boarding and alighting, the trapdoor tactics by difficulty; verify with bot tests on the test level and a golden run that rides each mechanism
- [ ] 2.8 A small test level with one of each mechanism (dev only) and its stamp; verify `level:check` green and the full-loop benchmark on it (onTick p99 under 12 ms)

## 3. The halt blockout (level designer; D4-D6, D9)

- [ ] 3.1 Tier S as level data (platform, hall, ticket office, café, kitchen, corridor, conveyor, platform see-saw); verify `level:check --level halt --tiers S` green, spare 25% or more, carries 10-40 m
- [ ] 3.2 Tier M (platform ends, track bed, luggage and parcels rooms, cellar, lift, trapdoor, track see-saw); verify `level:check` for M and a test that the trapdoor drops the cat onto the heap and the boiler stair leads back
- [ ] 3.3 Tier L (upper floor, flat stair, lift upper stop, dumbwaiter, cold store, mail chute); verify `level:check` for L and chute and dumbwaiter tests
- [ ] 3.4 Tier LG (goods yard and shed, turntable, hoist, dumbwaiter to the cold store); verify `level:check` for LG and turntable and hoist tests
- [ ] 3.5 Generated maps and metrics replace the sketches, as for the house; verify `npm run level:docs -- --check`
- [ ] 3.6 The art needs list per zone for the 3D artist (the house's `art-needs.md` format); verify: every instance and mechanism has an entry

## 4. Halt art (3D artist; D13)

- [ ] 4.1 Structure kit and S zones in night lighting; verify the art pack check and the reference phone at 30 fps median on tier S
- [ ] 4.2 Mechanism meshes (lift, dumbwaiter, conveyor, see-saws, trapdoor and lever, chute, turntable, hoist, call plates) with telegraph lamps; verify each matches its collision boxes in the art preview
- [ ] 4.3 M, L and LG zones and prop variants; verify `npm run size:check` (halt pack within 1.5 MB) and the art pack checks

## 5. UI for mechanisms (UI; D11)

- [ ] 5.1 The «Use» control (E; a touch button in the cheese slot or above jump), auto-call plates, lever cooldown display; verify with client tests and on a phone in emulation
- [ ] 5.2 Telegraph indicators readable at phone size, the lift departure dial, the reduce-motion behaviour; verify with screenshots on desktop and in mobile emulation

## 6. Playtests and release (everyone)

- [ ] 6.1 Playtests in every tier on desktop and phone, with notes in `docs/playtest.md`; tune timings and spots; verify: the notes list each tier's result
- [ ] 6.2 Golden runs on the halt pinned; the full-loop benchmark on the halt (onTick p99 under 12 ms); the reference phone at 30 fps median with 10 players for 3 minutes; verify with the benchmark and the phone report
- [ ] 6.3 Owner approval to make the halt public; verify: the approval is recorded, then the registry flag changes in its own PR

## Workflow follow-up

- Archive this change after 6.3, or split it into per-package changes on approval if the owner prefers.
- Production deploys only with the owner's explicit approval.
