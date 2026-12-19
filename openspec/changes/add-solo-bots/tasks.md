# Tasks

Implementation starts only after Codex Astra's plan review and the owner's approval of the game
design. Group 1 is the kitchen prototype (design D13), shared with group 1 of `rich-house-art`.
Groups 2-6 start only after the prototype gate (1.6).

## 1. Kitchen prototype (gate)

- [ ] 1.1 Align the level data names in the bot level contract (navigation nodes and edges, move types, body permissions, carrier flag, hiding-spot tags, exposure, capacity, zones, lighting mood) with `redesign-house-level` and update design D4; verify by a review comment from the level-design worker on the PR and `openspec validate add-solo-bots --strict`
- [ ] 1.2 Implement `validateBotLevel()` (design D4: walkable nodes, edge traversal with the shared physics per body, reachability, carrier routes, spot checks, zone symmetry) and run it in CI on the kitchen level data (the redesigned kitchen if available, otherwise a kitchen fixture over the current gray-box map); verify unit tests with one broken fixture per check, each failing with the named item
- [ ] 1.3 Minimal bot core for the kitchen: the anonymous screen-filtered percept builder (D3) with shared 150 ms wobble windows in `src/shared/flaw.ts` (client switched to the same schedule), the bounded planner (D5), a normal seeker brain and a normal mouse brain; verify perception unit tests (wall, outside the view, brief glimpse under reaction time, wobble out of view, disguised prop indistinguishable) and the brain import restriction test
- [ ] 1.4 Deterministic harness: fake clock, input log recording, replay with per-tick state hashes; verify a recorded kitchen round with 1 scripted human, 1 seeker bot and 3 mouse bots replays with identical hashes
- [ ] 1.5 Full-loop cost test: a real `Room` DO in the workers pool with one WebSocket client and 9 bots on the kitchen level for a full round; verify it reports whole-tick median and p99, the bot share, DO wall time per round and storage writes, recorded in the PR
- [ ] 1.6 Prototype gate: report the measured numbers, a short recorded play video (seeker and mouse view) and a re-estimate of groups 2-6 to the coordinator and owner; continue only after their approval, recorded in the PR

## 2. Shared pieces

- [ ] 2.1 Add `BOTS` constants (difficulty table, notice chances, flee distances, calm times, per-tick caps, memory caps, reservation cap, throttles) to `src/shared/constants.ts`; verify a unit test asserts the table from design D6 and the caps from D5
- [ ] 2.2 Add room state fields (`bot` on players, `seekerMode`, `botsSeek`, `botDifficulty`, `solo` settings, reservations, per-round flaw seed) with defaults that keep old stored rooms valid, and protocol messages `setBots`, `setSeekerMode` and `nextRound { settings? }` with guards; verify unit tests for parsing, clamping to capacity and loading a stored room without the fields
- [ ] 2.3 Collider grid for line of sight (shared); verify it gives the same answers as the brute-force check on 10,000 random segments over the full level

## 3. Room engine integration

- [ ] 3.1 Bots in rooms: create and remove, names and colors, capacity, replacement and bounded reservations (D11), host-only and lobby/results-only rules, throttles (D12); verify DO tests for every `game-rooms` bot scenario, including too many late joiners, a released reservation and bot setting spam
- [ ] 3.2 Atomic solo setup: `POST /api/rooms` with `solo`, settings stored with the room, applied in one turn when the creator joins (bots, seeker mode, round start, one state write), `nextRound` with settings applied or rejected as a whole; verify DO tests: creator never arrives (no bots, unused-room expiry), one write at solo start, a `nextRound` with invalid settings changes nothing
- [ ] 3.3 Seeker modes and bot rotation; verify unit tests for every `round-lifecycle` "Seeker rotation" scenario plus "never the host" with other humans present
- [ ] 3.4 Drive bots from `tick()` through the human handlers; verify the replay harness on the full engine: every bot intent appears in the input log as a client message and the replay is identical
- [ ] 3.5 Precedence rules (D8): humans-only connection rules, freeze without humans, "no humans left" end with no points, grace before deadline, deadline before bot intents, reserved bots score then leave, cold restart restores bots and resets brains; verify DO tests for each row of the D8 table and each "Rounds with bots and offline humans" scenario

## 4. Brains

- [ ] 4.1 Seeker brain at all difficulties: spot priority and memory, checking spots, observable clues only, chase and swing with aim error; verify seeded tests on the full level: an easy and a hard seeker each catch a static exposed mouse, neither reacts to a hider behind a wall or a prank out of view, and the hard seeker finds more of 5 scripted hidden mice in 110 s on average over 20 seeds than the easy one
- [ ] 4.2 Mouse brain at all difficulties: spot claiming, crouch and disguise, stillness, flee, cheese runs with drop on danger; verify seeded tests: 5 mice pick 5 distinct spots, a mouse flees from an approaching scripted seeker, a mouse completes a cheese run when the seeker is far, a carrier never uses a jump edge
- [ ] 4.3 Ghost brain; verify a test that a ghost bot's pranks respect both cooldowns and that it never stays within 1 m of a hiding hider for more than 2 s
- [ ] 4.4 Golden runs: one seeded round per role and difficulty on the full level with pinned final hashes; verify they pass in CI and replay identically
- [ ] 4.5 Rerun the full-loop cost test (1.5) on the full level with 9 bots; verify whole tick at most 5 ms median and 12 ms p99, bots at most 3 ms median, writes no more than for humans

## 5. Client

- [ ] 5.1 "Play solo" panel (role, count, difficulty, remembered), lobby bot controls for the host, bot badge, localized bot names, "bots unavailable" state, results "Change settings"; verify manually on desktop and in phone emulation in both languages, and a unit test that both dictionaries have the new keys
- [ ] 5.2 Dev-only bot debug overlay (paths, percepts, state per bot) behind `window.__nooks`; verify it is absent from the production bundle (build output grep)
- [ ] 5.3 Playtest checklist section for solo play (fairness, stuck bots, fun per difficulty) in `docs/playtest.md`; verify the owner runs it and the results are recorded in the PR

## 6. Release

- [ ] 6.1 `BOTS_ENABLED` flag (off by default) gating solo UI and bot messages; verify DO and client tests with the flag off show no bot UI and reject bot messages
- [ ] 6.2 Owner approval step: the owner approves enabling the flag in production after the 5.3 playtest; no production deploy without that approval
