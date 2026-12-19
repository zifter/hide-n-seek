# Tasks

Implementation starts only after Codex Astra's plan review and the owner's approval of the game
design. Group 1 is the kitchen pilot (design D13), shared as group 1 with `redesign-house-level` and
`rich-house-art`.
Groups 2-6 start only after the pilot gate (1.9).

## 1. Kitchen pilot (shared gate)

- [x] 1.1 Read the `LevelDef` of `redesign-house-level` (d830e08) through `LevelAdapter`: `nav.nodes` as `{ id, pos, zone }`, directed `nav.moves` (`from`, `to`, `move` in `walk`/`crouch`/`jump`/`drop`, `bodies`, `carrierOk`, optional `gate` naming a zone class); `spots` with `kind`, tags, exposure, capacity, `quality`, `cover` and `node`; zones with `bounds` as box lists, neighbours and `mood`; the tier compiled for the round (S 2-5, M 6-8, and L or LG alternating for 9-10); verify adapter unit tests on the pilot kitchen data, a tier test for each of S, M, L and LG that gated moves and closed zones are absent, and `openspec validate add-solo-bots --strict`
  - Done: `src/shared/level/adapter.ts`, `test/shared/level/adapter.test.ts` (kitchen data and one tier test each for S, M, L, LG); `openspec validate --all --strict` is green.
- [x] 1.2 Implement `validateBotLevel()` (design D4) with the physics sweeps run in CI and the contract stamp (level hash, physics hash, contract version) generated into the bundled level module, plus the start-time stamp check and structural checks in the Worker; run it per tier (S, M, L, LG) on the pilot kitchen data; verify unit tests with one broken fixture per check, a CI failure when the physics constants change without a new stamp, and a Worker test that a stamp mismatch disables bots
  - Done: `validateBotLevel()` in `src/shared/level/validate.ts`; physics sweeps and the stamp in CI (`npm run level:check`, `src/shared/level/kitchen-pilot.stamp.ts`); the Worker checks the stamp and the structural checks at the first bot room (`test/worker/bots.test.ts`: a stamp mismatch disables bots). Pilot finding: the 50 ms substep of D2 loses about 0.1 m of jump height, so bots and the validator step at 1/30 s.
- [x] 1.3 Minimal room integration: bots as room players created through a dev-only room option, driven from the real `tick()` through the human handlers, freeze without humans; verify DO tests that a bot's move, swing and disguise are accepted or rejected exactly as the same client messages
  - Done: bots are room players created by the solo/dev room setup (`POST /api/rooms` with `solo`, behind `BOTS_ENABLED`), driven from the real `tick()` through `handle()`, frozen without humans. Verified by a twin-engine test in `test/engine/bots.test.ts` (the Room DO engine answers every bot intent exactly as the same client message) and DO tests of the solo room in `test/worker/bots.test.ts`.
- [x] 1.4 Per-disguise flaw seed: stored with the disguise from the round RNG, sent in snapshots to clients that render the disguise, client wobble switched to `src/shared/flaw.ts`, and the room-level window cache (design D3); verify unit tests that the client and the percept builder get the same windows for a seed, and a DO test that the seed is not sent to recipients who do not render the disguise
  - Done: `src/shared/flaw.ts` (client wobble switched to it), the seed and the copied variant stored with the disguise and sent only in the snapshot entries of recipients that render it, the room window cache in the driver; `test/engine/flaw.test.ts`, `test/engine/perceive.test.ts`.
- [x] 1.5 Timing instrumentation in the engine (advance, disguise settling, percepts, planning, brains, intents, snapshot building and sending), readable from tests and a dev-only endpoint; verify a DO test first measures the clock resolution available in the Workers test runtime (which may coarsen or freeze `performance.now()` and `Date.now()` during a request) and, only if it is fine enough, requires non-zero timings for each stage after a tick with bots; otherwise it accumulates timings over many ticks or uses an injected test clock, and records which method was used and that the endpoint is absent from production builds
  - Done: per-stage timings in `RoomEngine` (advance, settle, percepts, planning, brains, intents, snapshot building), `GET /api/dev/timings/<code>` behind `DEV_TOOLS` (404 without it). The DO test measured the Workers test runtime clock at about 1 ms resolution, too coarse for per-stage timings, so it injects a counting test clock (recorded in the test output); `npm run bench:bots` measures the same loop with a fine clock in Node.
- [x] 1.6 Minimal bot core for the kitchen: the anonymous screen-filtered percept builder with deduplicated, budgeted wobble events (D3), the bounded planner (D5), a normal seeker brain and a normal mouse brain; verify perception unit tests (wall, outside the view, brief glimpse under reaction time, wobble out of view, one event per window, disguised prop indistinguishable) and the brain import restriction test
  - Done: `src/worker/bots/perceive.ts`, `planner.ts`, `brains/seeker.ts`, `brains/mouse.ts`; perception tests (wall, outside the view, brief glimpse, wobble out of view, one event per window, disguised prop indistinguishable, LOS budget, dark zones) and the brain import restriction test.
- [x] 1.7 Replay harness (D10): recorded inputs (human messages, connection events, timer events with firing times) separate from the expected intent trace; verify a recorded kitchen round with 1 scripted human, 1 seeker bot and 3 mouse bots replays with identical state hashes and intents, and that an altered brain reports the first diverging tick and bot
  - Done: `src/worker/bots/replay.ts`; `test/engine/bots.test.ts` replays a recorded kitchen round (1 scripted human, 1 seeker bot, 3 mouse bots, 450 ticks, alarms) with identical hashes and intents, and an altered brain reports the first diverging tick and bot.
- [x] 1.8 Full-loop DO benchmark with the instrumentation: a real `Room` DO with one WebSocket client and 9 bots on the kitchen level for a full round; verify it reports whole-tick median and p99, the per-stage split, DO wall time per round and storage writes, recorded in the PR
  - Done: `test/worker/bench.test.ts` (real Room DO, one WebSocket client, 9 bots, full rounds) and `npm run bench:bots`; numbers in the pilot PR.
- [ ] 1.9 Pilot gate (shared with `redesign-house-level` and `rich-house-art`): report the measured numbers, a short recorded play video (seeker and mouse view) and a re-estimate of groups 2-6 to the coordinator and owner; continue only after their approval, recorded in the PR
  - Pilot status: measurements, the play video and the re-estimate of groups 2-6 are reported in the pilot PR and to the coordinator; waiting for the owner and coordinator approval.

## 2. Shared pieces

- [ ] 2.1 Add `BOTS` constants (difficulty table, notice chances, flee distances, calm times, per-tick caps, memory caps, reservation cap, throttles) to `src/shared/constants.ts`; verify a unit test asserts the table from design D6 and the caps from D5
- [ ] 2.2 Add room state fields (`bot` on players, `seekerMode`, `botsSeek`, `botDifficulty`, `solo` settings, reservations, per-round flaw seed) with defaults that keep old stored rooms valid, and protocol messages `setBots`, `setSeekerMode` and `nextRound { settings? }` with guards; verify unit tests for parsing, clamping to capacity and loading a stored room without the fields
- [ ] 2.3 Collider grid for line of sight (shared); verify it gives the same answers as the brute-force check on 10,000 random segments over the full level

## 3. Room engine integration

- [ ] 3.1 Bots in rooms: create and remove, names, colors shared only among bots with the bot marker, joins into non-full rooms without replacement, replacement and bounded reservations in full rooms (D11), host-only and lobby/results-only rules, throttles (D12); verify DO tests for every `game-rooms` bot scenario, including thirteen records with 12 colors, a human taking a bot's color, too many late joiners, a released reservation and bot setting spam
- [ ] 3.2 Atomic solo setup: `POST /api/rooms` with `solo`, settings stored with the room, applied in one turn when the creator joins (bots, seeker mode, round start, one state write), `nextRound` with settings applied or rejected as a whole; verify DO tests: creator never arrives (no bots, unused-room expiry), one write at solo start, a `nextRound` with invalid settings changes nothing
- [ ] 3.3 Seeker modes and bot rotation; verify unit tests for every `round-lifecycle` "Seeker rotation" scenario plus "never the host" with other humans present
- [ ] 3.4 Complete the bot driver for all roles and phases on the full engine; verify the replay harness: every bot intent appears in the expected trace as a client message, and replays of rounds with every role are identical
- [ ] 3.5 Precedence rules (D8): timestamp order with the tie rank, humans-only connection rules, freeze without humans, "no humans left" end with no points, deadline before same-tick bot intents, the round continuing while bot mice remain (unchanged `checkEnd()`), reserved bots score then leave, cold restart restores bots and resets brains; verify DO tests for each row of the D8 table and each `round-lifecycle` bot scenario, plus delayed-advance tests: one advance covering several deadlines in both orders and exact ties gives the same result as advances on time

## 4. Brains

- [ ] 4.1 Seeker brain at all difficulties: spot priority and memory, checking spots, observable clues only, chase and swing with aim error; verify seeded tests on the full level: an easy and a hard seeker each catch a static exposed mouse, neither reacts to a hider behind a wall or a prank out of view, and the hard seeker finds more of 5 scripted hidden mice within the seeking time from the shared table for 6 players on average over 20 seeds than the easy one
- [ ] 4.2 Mouse brain at all difficulties: spot claiming, crouch and disguise, stillness, flee, cheese runs with drop on danger; verify seeded tests: 5 mice pick 5 distinct spots, a mouse flees from an approaching scripted seeker, a mouse completes a cheese run when the seeker is far, a carrier only uses `carrierOk` moves
- [ ] 4.3 Ghost brain; verify a test that a ghost bot's pranks respect both cooldowns and that it never stays within 1 m of a hiding hider for more than 2 s
- [ ] 4.4 Golden runs: one seeded round per role and difficulty on the full level with pinned final hashes; verify they pass in CI and replay identically
- [ ] 4.5 Rerun the full-loop cost test (1.8) on the full level with 9 bots; verify whole tick at most 5 ms median and 12 ms p99, bots at most 3 ms median, writes no more than for humans

## 5. Client

- [ ] 5.1 "Play solo" panel (role, count, difficulty, remembered), lobby bot controls for the host, bot badge, localized bot names, "bots unavailable" state, results "Change settings"; verify manually on desktop and in phone emulation in both languages, and a unit test that both dictionaries have the new keys
- [ ] 5.2 Dev-only bot debug overlay (paths, percepts, state per bot) behind `window.__nooks`; verify it is absent from the production bundle (build output grep)
- [ ] 5.3 Playtest checklist section for solo play (fairness, stuck bots, fun per difficulty) in `docs/playtest.md`; verify the owner runs it and the results are recorded in the PR

## 6. Release

- [ ] 6.1 `BOTS_ENABLED` flag (off by default) gating solo UI and bot messages; verify DO and client tests with the flag off show no bot UI and reject bot messages
- [ ] 6.2 Owner approval step: the owner approves enabling the flag in production after the 5.3 playtest; no production deploy without that approval
