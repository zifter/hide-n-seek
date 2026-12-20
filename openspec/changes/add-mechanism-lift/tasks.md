# Tasks

Phase 3 of 5. Needs `add-map-choice` and `add-halt-s-tier` (support credit for belts).

## 1. Model and physics

- [ ] 1.1 Mechanism definitions in the level format and the integer lift pose; verify with unit tests on poses at phase boundaries and rounding cases
- [ ] 1.2 Support tracking (attach, detach, transfer at a flush stop), anchors in cage space, rider advance every tick before snapshot, net, LOS, triggers, holds and checkpoints; verify with engine tests: boarding, leaving, transfer, a jump off, a rider with no uploads for 2 s
- [ ] 1.3 `checkMove` for riders (local motion checked; credit only while attached) and the vertical envelope for every walker; verify with tests: full ride accepted, a faked 3 m rise over one 100 ms interval and over five intervals corrected, a claim of support the server does not hold checked in world space, normal jumps and stairs unaffected
- [ ] 1.4 Cheese on the cage, holds on the cage (anchor frozen), disconnect and reconnect aboard; verify with engine tests for each

## 2. Trigger state machine and replay

- [ ] 2.1 Persisted lift state with `seq`, `reopens`, `dwellUntil` and plate latches, closed-form phase advance, calls (plate, use, panel), deterministic concurrency, idempotent repeats, one pending call, a dwell capped at 8 s that same-floor presses cannot extend past a pending call, door reopening; verify with engine tests for each rule and a delayed alarm landing in the same state as on-time ticks
- [ ] 2.2 Restore mid-ride, with a pending call, after two reopenings, and while a player stands on a fired plate; verify with restore tests that each continues exactly as without the restore
- [ ] 2.3 Replay feeds tick times and external messages only; recomputes plate and bot activations; asserts transitions, anchors, intents and state; verify with the replay fixtures of design D4
- [ ] 2.4 Golden runs on the fixture (one per role), pinned on Node 22; verify `npx vitest run test/engine/golden.test.ts`

## 3. Sync and client

- [ ] 3.1 `mech` events with `seq`, room-view state, `on` and local positions in snapshots and uploads; verify with protocol and engine tests, and a client test that ignores an older `seq`
- [ ] 3.2 Client prediction on supports and remote interpolation in cage space with the 150 ms handoff; verify with a recorded ride at 200 ms simulated latency: the rendered rider stays within 5 cm of its true trajectory in the cage's local frame, boarding and leaving included
- [ ] 3.3 Lift meshes with the cage and four doors as separate transforms, blob shadow, telegraph lamp and countdown dial, reduce motion; verify in the art preview and with screenshots on desktop and in phone emulation

## 4. Validation

- [ ] 4.1 Timeline simulation with adversarial calls, exact phase boundaries and reach-band crossings; the 4 s rule, stop reach from a seeker cell on the static route graph, the plate and panel within that cell's reach, door blockers within net reach, gate cuts, swept clearance; verify with the four failing fixtures of design D6, the fixture level passing, and two engine tests (a waiting seeker calls the cage and nets the rider; a rider holding the far door is netted after the seeker arrives by the stair)
- [ ] 4.2 Stamp with mechanism results and the contract version; verify the stamp test and a CI run, and report the time the temporal checks take

## 5. Bots

- [ ] 5.1 `use` and `ride` nav moves, arrival-time wait costs, missed-ride replans, boarding only when open, alighting at the target, visible-percept rules; verify with bot tests on the fixture (mouse and seeker), including a missed ride that switches to the stair

## 6. Controls

- [ ] 6.1 «Use» on F (E unchanged), the touch button above jump, plates that re-arm after stepping off; verify with client tests (keyboard priority, touch while moving and turning, touch cancel), both languages, safe areas
- [ ] 6.2 Reaction test from the last safe step with 200 ms latency and jitter; verify with an engine test that the mouse can board or back off before the doors close

## 7. Budgets

- [ ] 7.1 Galaxy A52 and iPhone 11 on the fixture scene (10 players, 3 minutes, real lights, moving cage and doors, dynamic LOS); verify the report: 30 fps median or more, fewer than 5% of frames over 50 ms, memory and stalls recorded
- [ ] 7.2 Full-loop benchmark with 10 riders; verify onTick p99 under 12 ms

## Workflow follow-up

- Archive after merge. Phase 4 installs the lift in the halt.
