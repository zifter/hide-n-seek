# Tasks

Implementation starts only after Codex Astra's plan review and the owner's approval of the game
design. Groups 2-4 can start on the interim fixture (design D9); group 5 needs `redesign-house-level`.

## 1. Alignment

- [ ] 1.1 Align the level data names this change reads (navigation graph, edge move types and body permissions, hiding-spot tags, exposure, capacity, zones) with `redesign-house-level` and update design D4; verify by a review comment from the level-design worker on the PR and by `openspec validate add-solo-bots --strict`
- [ ] 1.2 Add the interim navigation fixture for the gray-box house under `test/fixtures/` and a level-data adapter interface the bot code reads through; verify a unit test that loads the fixture through the adapter

## 2. Shared pieces

- [ ] 2.1 Add `BOTS` constants (difficulty table, flee distances, calm times, per-tick caps, stuck timeouts) to `src/shared/constants.ts`; verify a unit test asserts the table from design D6
- [ ] 2.2 Add room state fields (`bot` on players, `seekerMode`, `botsSeek`, `botDifficulty`) with defaults that keep old stored rooms valid, and protocol messages `setBots` and `setSeekerMode` with guards; verify unit tests for parsing, clamping to capacity and loading a stored room without the fields
- [ ] 2.3 Add perception helpers: view cone, range scaling by posture and spot tags, line of sight to body sample points with a per-tick cap, and a spatial grid over map boxes for line of sight; verify unit tests: hider behind a wall, outside the cone, crouched beyond 0.7 x range, disguised and still, and that the grid gives the same answers as the brute-force check on random segments
- [ ] 2.4 Add the navigation planner: A* over the graph with move-type and body filters, path cache, nearest-node lookup; verify unit tests: carrier avoids jump edges, seeker avoids mouse-only edges, unreachable goal returns no path

## 3. Room engine integration

- [ ] 3.1 Add bots to rooms: create and remove on `setBots`, names and colors, capacity and human replacement (design D11), host-only and lobby/results-only rules; verify DO tests for every `game-rooms` bot scenario
- [ ] 3.2 Seeker modes and bot rotation; verify unit tests for every `round-lifecycle` "Seeker rotation" scenario plus "never the host" with other humans present
- [ ] 3.3 Drive bots from `tick()`: intents executed through the human handlers (`move`, `swingStart`, `disguise`, `takeStart`/`takeCommit`, `dropCheese`, `prank`); verify an equivalence test that replays a recorded bot intent log as client messages on a second engine and gets the same state
- [ ] 3.4 Humans-only connection rules: freeze without humans, abort at the last human's grace expiry, bots removed, emptiness and expiry ignore bots, cold restart restores bots and resets brains; verify DO tests for the `bot-players` "never keep a room alive" scenarios and a cold restart mid-round with bots

## 4. Brains

- [ ] 4.1 Seeker brain: spot priority and memory, checking spots, clue handling (seen hider, crumbs, missing cheese, pranks), chase and swing with aim error; verify seeded simulation tests on the fixture: an easy and a hard seeker each catch a static exposed mouse, neither swings at a mouse behind a wall, and the hard seeker finds more of 5 scripted hidden mice in 110 s on average over 20 seeds than the easy one
- [ ] 4.2 Mouse brain: spot claiming on the blackboard, crouch and disguise, stillness, flee, cheese runs with drop on danger; verify seeded tests: 5 mice pick 5 distinct spots, a mouse flees from an approaching scripted seeker, a mouse completes a cheese run when the seeker is far, a carrier never uses a jump edge
- [ ] 4.3 Ghost brain; verify a test that a ghost bot's pranks respect both cooldowns and that it never stays within 1 m of a hiding hider for more than 2 s
- [ ] 4.4 CPU benchmark in the workers pool: 9 bots, full seeking phase; verify median at most 3 ms and p99 at most 8 ms per tick on the fixture, and rerun on the redesigned level in 5.2
- [ ] 4.5 Write-count tests from `add-playable-mvp` rerun with 1 human and 9 bots; verify no more writes than the same actions by humans

## 5. Real level and client

- [ ] 5.1 Switch the adapter to the `redesign-house-level` data; verify the edge-walk test passes for every edge of the real graph with the shared physics
- [ ] 5.2 Rerun 4.1, 4.2 and 4.4 on the real level; verify all pass and record the benchmark numbers in the PR
- [ ] 5.3 Client: "Play solo" panel (role, count, difficulty, remembered), lobby bot controls for the host, bot badge, localized bot names, results "Change settings"; verify manually on desktop and in phone emulation in both languages, and unit tests that both dictionaries have the new keys
- [ ] 5.4 Dev-only bot debug overlay (paths, percepts, state per bot) behind `window.__nooks`; verify it is absent from the production bundle (build output grep)
- [ ] 5.5 Playtest checklist section for solo play (fairness, stuck bots, fun per difficulty) in `docs/playtest.md`; verify the owner runs it and the results are recorded in the PR

## 6. Release

- [ ] 6.1 `BOTS_ENABLED` flag (off by default) gating solo UI and bot messages; verify DO and client tests with the flag off show no bot UI and reject bot messages
- [ ] 6.2 Owner approval step: the owner approves enabling the flag in production after the 5.5 playtest; no production deploy without that approval
