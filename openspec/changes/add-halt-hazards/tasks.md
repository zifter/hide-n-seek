# Tasks

Phase 4 of 5. Needs phases 1-3. Each group 3-7 is its own PR.

## 1. Compiler

- [ ] 1.1 Explicit target floors for vertical openings; verify with a compile test: a ground-floor opening over the cellar lands in the cellar, not on the track bed

## 2. Static tiers

- [ ] 2.1 Tier M blockout (platform ends, track bed with ramps and drops, luggage and parcels rooms); verify `level:check --level halt --tiers M` green within targets
- [ ] 2.2 Tier L blockout (parlour, bedroom, gallery, flat kitchen, flat stair, gallery drop); verify `level:check` for L
- [ ] 2.3 Tier LG blockout (yard, shed with crate steps to the loft, coal store with the coal stair to the yard and the cellar stair to the luggage room, fixed bridge over the 5.4 m turntable pit); verify `level:check` for LG with every gate shut (two static exits from the coal store)
- [ ] 2.4 Generated maps and metrics for M, L and LG; verify `npm run level:docs -- --check`

## 3. Lift in the halt

- [ ] 3.1 Install the phase 3 lift (L: ground-bedroom; LG: ground-coal store); verify `level:check` for L and LG including the temporal checks, and bot ride tests on the halt

## 4. See-saws

- [ ] 4.1 See-saw state machine (load counts, 300 ms hold, cancellation, ties), tip poses, riders; verify with engine tests for concurrent riders and cancellation, and replay fixtures
- [ ] 4.2 Platform and track see-saws in the halt, the timetable shelf spot; verify `level:check` for S and M (shelf catchable, drop exit)

## 5. Trapdoor

- [ ] 5.1 Lever and trapdoor state machine (1.2 s countdown, 3 s open, 25 s lock), falls, carriers keep cheese; verify with engine tests and the reaction test from the last safe step at 200 ms latency with jitter
- [ ] 5.2 Trapdoor in LG and bot tactics from visible percepts; verify `level:check` for LG (landing exits, no route needs it) and bot tests

## 6. Dumbwaiter

- [ ] 6.1 Dumbwaiter (mice and carriers; café-flat kitchen; hatches open at stops; no transforming aboard); verify engine tests, `level:check` for L (temporal rule, hatch reach) and bot tests

## 7. Chute

- [ ] 7.1 Mail chute as static geometry with explicit ends; verify `level:check` for L (one-way walk for both small bodies, landing exits) and a physics test of a carrier sliding

## 8. Art, budgets, playtests and release

- [ ] 8.1 Art for M, L and LG zones and the mechanisms (separate moving parts); verify the art pack checks and `npm run size:check`
- [ ] 8.2 Galaxy A52 and iPhone 11 on dressed L and LG; server benchmark on L and LG; CI times per tier; verify the reports against the phase 3 thresholds
- [ ] 8.3 Playtests in every tier, notes in `docs/playtest.md`, and the originality check repeated on the final blockout and art; verify: the notes and the check are recorded
- [ ] 8.4 Ask the owner to make the halt public (phase 5 motion off); verify: the decision is recorded, then the registry flag changes in its own PR

## Workflow follow-up

- Archive after merge. No production deploy without the owner's approval.
