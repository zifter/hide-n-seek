# Tasks

Phase 2 of 5. Needs `add-map-choice` (phase 1). The concept and sketches are done here (group 0).

## 0. Concept and sketches

- [x] 0.1 Settings, recommendation, roadmap layout, art list and sketch model with assertions; verify `node openspec/changes/add-halt-s-tier/layout/gen-plan.mjs` exits 0 (no problems; every tier at least 25% spare unrounded, in the full plan and in the static fallback)
- [x] 0.2 Astra review of the phased plan and the owner's approval of the setting and its working name; verify: the decision is recorded in design.md (Astra approved phases 1-2 at c8e422a; the owner approved «Полустанок» and the build on 2026-12-20; PR #22)

## 1. Belt physics and checks

- [x] 1.1 Surface velocity on supporting boxes in the shared walker, inherited by a walker that jumps or falls off until it lands; verify with physics tests: westward riding, eastward against the belt, walkways at normal speed, boarding by the step as a carrier, a jump on the belt
- [x] 1.2 Belt state per walker (`off`, `on`, `launched` for up to 1,200 ms) from accepted positions, and credit for intervals starting `on` or `launched`; verify with shared-walker traces at 30 Hz and 100 ms uploads: stepping on and off, a full-speed jump on the belt through landing and a second jump (no correction), the same with depleted tolerance (no correction), a jump off onto the floor, a curved path across the belt end, a crossing with both endpoints off (no credit), a 500 ms gap while boarding (bounded), belt speed claimed off the belt (corrected)
- [x] 1.3 Idle riders and dropped cheese carried to the belt end by the server, with the accepted position and time moved to the advanced point so resumed uploads cannot claim the interval again; traps refused on the belt; verify with engine tests including a resume after an advance
  - Done: `test/engine/halt.test.ts` (an idle rider is carried to the west end, a resumed upload is accepted) and `test/shared/belt-check.test.ts`. Dropped cheese is placed at its resting point past the belt's end at once (one drop event, no per-tick cheese traffic). A mousetrap placed on a belt is refused (`on_belt`, in both languages; `test/engine/economy.test.ts`), and a held walker is never carried by the idle advance.
- [x] 1.4 Belt-aware free-space walks and carries in the validator, the belt in the level hash and its physics in the stamp sources; verify with a broken fixture (a carry that is only within 10 m thanks to the belt is still measured walked) and the stamp test
  - Done: physics walks of nav moves use the shared walker, so they ride the belt; carry routes are free-space metres, which the belt never shortens (no fixture needed: the metric is geometric). The belt is in the level hash (`test/shared/level/halt.test.ts`), and `physics.ts` and `compile.ts` are stamp sources (every map restamped).

- [x] 1.5 Review of PR #24 at 73ab059: the boarding upload (a jump between uploads after boarding is no longer rejected), footprint support on the belt for the client and the server (no stranding on the west lip; idle riders walked by the shared walker), the `belt` correction and resync gate (a stale upload cannot undo an idle advance), no trap holds on riders and no credit for held time, and the 10-player spawn test on a forced tier S; verify `test/shared/belt.test.ts`, `test/shared/belt-check.test.ts`, `test/engine/halt.test.ts`

- [x] 1.6 Re-review of PR #24 at 3dd7c87: the step-up allowance (boarding right after a regular upload at 60 and 120 Hz with the tolerance used up), correction ids (`ack`) so only the answer to the latest belt correction ends the wait, and credit starting at the release of a silent hold, all in the shared `checkWalkerMove`; verify `test/shared/belt-check.test.ts` (30, 60 and 120 Hz through the real `Uploader`) and `test/engine/halt.test.ts`

- [x] 1.7 With map choice merged (add-map-choice, PR #23): the halt is a full registry entry (private, `map.halt` «Полустанок» / "Branch-Line Halt", players 2-10, the house's tier table, art pack `halt`) and needs the client feature `belt`, which this client declares; clients without it never get the halt chosen and are refused a live halt round. Verify `test/engine/map-choice.test.ts` (the halt is listed as `client_support` for clients without the feature), `test/client/socket.test.ts`, and the per-map source hash (`scripts/stamp-sources.mjs`, `test/scripts/stamp-sources.test.ts`)

- [x] 1.8 Re-review of PR #24 at 379fc7f: a reply carrying a superseded correction id is ignored also after the 1 s wait; the halt validator runs in CI (the level matrix lists the halt); verify `test/engine/halt.test.ts` and the CI log

## 2. Tier S blockout

- [x] 2.1 `src/shared/level/halt.ts` tier S (zones, instances, 27 spots with the shelf's crate steps, 4 cheese, 2 holes, 12 hider spawns in two zones, nav graph, props), registered private; verify `npm run level:check -- --level halt --tiers S` green within the targets, twelve distinct hider spawns that each stand and get one hider each in a 10-player stress roster, and an eastbound cat path on each belt walkway in the compiled free space, with `stepWalker`, with bot navigation and with touch steering in phone emulation
  - Done: `level:check` for the halt has no issues (142 boxes with the stove flue, 3.1 M hider samples, carries 12.7-16.5 m); 12 spawns, 9 hiders on 9 distinct points (`test/engine/halt.test.ts`); the cat walks both walkways on the compiled map (`test/shared/level/halt.test.ts`); the nav moves along both walkways pass the physics checks for both bodies; bots play a 60 s round on each side with every move accepted. Touch steering on a phone is left to the playtest (3.4).
- [x] 2.2 `level:check --write --partial` for private maps (a stamp listing its tiers; bots and solo refuse unlisted tiers; public maps need all four); verify with script and Worker tests
  - Not needed: until M, L and LG are built they open the same zones as S (as the house did before its upper floors), so the regular four-tier stamp covers the halt and the validator checks the one shared map once (62 s).
- [ ] 2.3 The static-fallback check in the validator (no mechanism but belts required); verify with a broken fixture that needs a lift
  - Moved to `add-mechanism-lift`: no level has a mechanism yet, so the check has nothing to test until the first lift exists.
- [x] 2.4 Generated maps and metrics replace the sketches for S; verify `npm run level:docs -- --check`
  - Done: `maps/rooms/*.svg` and `art-needs.md` from `npm run level:docs`; the sketches stay as the roadmap for M, L and LG.

## 3. Art, scene and budgets for S

- [ ] 3.1 The S art (D8, the list in `art-needs.md`; 3D artist) with night lighting, the belt arrows and the home cues; verify the art pack checks and `npm run size:check` (the halt pack within its budget)
- [ ] 3.2 A private stress harness forcing tier S with 10 players for 180 s (the engine's `forceTier` option exists; the 9-hider spawn test uses it); phone budget on the Galaxy A52 and the iPhone 11 under it (dressed S); verify the report: 30 fps median or more, fewer than 5% of frames over 50 ms, no stall over 200 ms, memory recorded
  - Harness done: `?level=halt&tier=S` on a development server (the dev-only `tier` in the solo creation body, room state `devTier`; production ignores it, `test/worker/bots.test.ts`), and `bench:bots --tier`. By the owner's decision the phone part is a short, rough check (open the link, play a round, watch the FPS counter) rather than a full measurement; it waits for the dressed S (PR #25), and the steps are in `docs/playtest.md` (The Branch-Line Halt, tier S). A precise profile is taken only if the game feels choppy.
- [x] 3.3 Server and CI budgets; verify the full-loop benchmark on the halt S (onTick p99 under 12 ms) and the CI log (the halt S job under 60 minutes)
  - Done: `npm run bench:bots -- --level halt --tier S` gives a tick p99 of about 0.3-0.5 ms per role (1 human + 9 bots); the Workers-runtime full-loop benchmark on the halt's S tier (`test/worker/bench.test.ts`) gives an `onTick` p99 of 1.0 ms (the clock's resolution) against 12 ms; the halt's level jobs in CI take 2-3.5 min each.
- [ ] 3.4 Playtest S with bots and friends; notes in `docs/playtest.md`; verify: the notes cover camping the corridor, reading the way home on a phone, and the belt

## Workflow follow-up

- Archive after merge. The halt stays private.
