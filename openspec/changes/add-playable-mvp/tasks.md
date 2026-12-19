# Tasks

## 1. Project scaffolding

- [ ] 1.1 Create `package.json` (ESM, Node 22+), strict `tsconfig.json`, `vite.config.ts` with `@cloudflare/vite-plugin`, `wrangler.jsonc` per design D12 (no deploy yet), `.gitignore`, `.nvmrc`; verify `npm ci && npm run typecheck && npm run build` succeeds on an empty game shell
- [ ] 1.2 Add Vitest for `src/shared` and `src/client`, and `@cloudflare/vitest-pool-workers` for `src/worker`; verify `npm test` runs one placeholder test in each pool
- [ ] 1.3 Add `.github/workflows/ci.yml` (PR + main: install, typecheck, test, build); verify the workflow is green on the PR
- [ ] 1.4 Update README with project summary, `npm run dev` (including `--host` for phones) and the OpenSpec workflow; verify the documented commands run as written

## 2. Shared rules and map

- [ ] 2.1 Add `src/shared/constants.ts` with every timer, distance, limit and score value from the specs (scores marked provisional), plus standing/crouched eye heights; verify a unit test asserts the spec values (45 s, 180 s, 4 m, 0.75 m, 1.5 s, 0.5 s movement credit, 2/4/10 players, 30 s grace, 2 min ticket, 10 min expiry)
- [ ] 2.2 Implement room code generation and normalization (24-letter alphabet, case-insensitive); verify unit tests for alphabet, length and normalization
- [ ] 2.3 Implement name sanitizing/deduplication and taken-color computation; verify unit tests for trimming, control characters, 16-char limit, duplicate suffixes and taken colors
- [ ] 2.4 Implement seeker rotation and scoring (including forfeits: no points for the forfeiter, no catch points, all-caught bonus only when every hider was caught; aborted rounds score nothing) as pure functions; verify unit tests for every rotation, scoring, forfeit and abort scenario in `round-lifecycle`
- [ ] 2.5 Implement the deadline table and pure `advance(state, now)` (phase ends, grace expiries, host ticket/unjoined room, empty-room expiry; deadline order; keyed idempotent application; host succession; all-offline abort); verify unit tests: duplicate and late alarms, several overdue deadlines applied in order, catch after the seeking deadline rejected, early alarm re-arms only, host succession cases in `game-rooms`
- [ ] 2.6 Implement `viewFor(state, recipient)` per design D8; verify unit tests for each role and phase: seeker in hiding gets no hiders, hiders see each other and the seeker, the living get no ghosts or spectators, restricted spectators get only the seeker, ghosts get everyone
- [ ] 2.7 Define the gray-box house map as AABB data with areas, spawn points (1 seeker, 10+ hiders) and bounds; verify a test that spawns are inside bounds, not inside boxes, and distinct
- [ ] 2.8 Implement capsule-vs-AABB movement with gravity, jump, crouch height and 0.3 m step-up, plus ghost free flight with vertical movement and bounds clamp; verify unit tests: wall stop/slide, stairs to the attic, crouch under a low gap, no double jump, ghost up/down through floors stops at bounds
- [ ] 2.9 Implement `eyePoint(pos, posture)`, segment-vs-AABB line of sight and the catch check (distance from eye to capsule, line of sight to head or center); verify unit tests: clear sight, wall in between, crouched seeker under a table, distance at and above 4.75 m
- [ ] 2.10 Implement the movement sanity check with elapsed-time credit capped at 0.5 s; verify unit tests: normal walk accepted, teleport rejected, teleport after 60 s idle rejected, out-of-bounds rejected
- [ ] 2.11 Define protocol v1 message types (including `resync` and `color_taken`) and server-side guards in `src/shared/protocol.ts`; verify unit tests that malformed and wrong-version messages are rejected

## 3. Worker and room server

- [ ] 3.1 Implement Worker routing: `POST /api/rooms`, `POST /api/rooms/lookup`, `GET /ws/:code`, 405 for GET on API paths, 4-letter deep link → `index.html`, 404 otherwise, Origin required and matched on API and WebSocket; verify workers-pool tests for each route, 403 on foreign and missing Origin, 405 on GET
- [ ] 3.2 Add the room-creation rate limit through the Rate Limiting binding behind a small interface; verify a workers-pool test with a mocked binding that reports "over limit" gets 429 and creates no room (no test depends on the real per-location limiter)
- [ ] 3.3 Implement the `Room` Durable Object storage and the single alarm: load state in `blockConcurrencyWhile`, call `advance()` first in `alarm()`, every socket handler and every RPC, write state on change, re-arm to the earliest deadline or delete the alarm; verify DO tests: the phase ends with no traffic, a double `alarm()` call advances once, an input after an overdue deadline sees the advanced phase, and the room is deleted after expiry with no requests
- [ ] 3.4 Implement `create()` with the host ticket, `lookup()` with taken colors, join/rejoin with reconnect token hashes, epochs and stale-socket fencing, profiles, capacity and grace periods; verify DO tests: creator with the ticket becomes host after a friend joined first, a reused ticket gives no host, an unused room is deleted after 2 min, `color_taken` on a race, full room, reconnect within grace, removal after grace, an old socket's move and late close are ignored
- [ ] 3.5 Implement the round state machine on top of `advance()`: start rules (min 2), rotation, players in grace sit out at round start, restricted spectators for late joiners, catchable disconnected hiders, forfeits, seeker-loss and all-offline aborts, results; verify DO tests with the fast-rounds config for every `round-lifecycle` scenario
- [ ] 3.6 Implement the snapshot loop with `ensureLoop()`/`stopLoop()` (one handle, `advance()` each tick), movement uploads with the capped-credit sanity check, seeker freeze, corrections, attachment updates at most 1/s, and all state messages built by `viewFor()`; verify DO tests: no messages in an idle lobby, exactly one loop after start + wake + rejoin, the seeker's welcome/rejoin in hiding has no hiders, a late joiner gets no hider states
- [ ] 3.7 Implement wake/restart: rebuild connections from `getWebSockets()` and attachments, `advance()`, `ensureLoop()`, send `resync` to every current socket; verify DO tests that simulate hibernation and eviction mid-round: phase, deadlines and scores are kept, stationary clients receive `resync` and their reply becomes the accepted position, and a hider in grace stays catchable at the attachment position
- [ ] 3.8 Implement catch validation (phase, role, target in play or in grace, eye-point distance, line of sight, cooldown) and catch broadcast; verify DO tests for every `seeker-tagging` scenario
- [ ] 3.9 Implement the per-connection message rate limit; verify a DO test that 100 messages in one second close the connection

## 4. Client core

- [ ] 4.1 Build the three.js scene from map data (gray materials per tag, phone-friendly renderer settings) and simple avatar meshes with name labels; verify manually that the house and avatars render on desktop and a phone
- [ ] 4.2 Add an early performance check: a debug scene with 10 simulated moving avatars and an on-screen FPS/frame-time meter; verify on the reference Android phone (Galaxy A52 class) and an iPhone 11 that a 3-minute run meets the `player-controls` mobile performance scenario, and record the numbers in the PR
- [ ] 4.3 Implement i18n (`ru`/`en` typed dictionaries, detection from browser languages, switch remembered in localStorage, message-code rendering); verify unit tests for detection order and that both dictionaries have the same keys
- [ ] 4.4 Implement the WebSocket client (join/rejoin with token and host ticket in sessionStorage, backoff reconnect up to 30 s, server clock offset, "reconnecting" indicator, immediate full state reply to `resync`); verify unit tests with a mock socket for reconnect, clock offset and resync reply while stationary
- [ ] 4.5 Implement start screen and lobby (create, lookup by code or link, name, color picker with taken colors and `color_taken` retry, player list, host badge, copy link, start rules and the 4-player hint); verify manually in two browsers that create/join/start flows match `game-rooms` scenarios
- [ ] 4.6 Implement the local player controller with shared physics and movement upload (10 Hz cap, only on change or resync); verify a unit test for the upload throttle and manually that local movement matches the collision tests
- [ ] 4.7 Implement remote player interpolation (~100 ms delay, hold up to 250 ms on gaps) and correction handling; verify unit tests for the interpolation buffer
- [ ] 4.8 Implement role cameras (hider third-person with wall pull-in, seeker first-person at `eyePoint`, ghost free-fly, restricted spectator view); verify a unit test that the seeker camera position equals `eyePoint` for both postures, and manually that the hider camera never shows through walls

## 5. Controls

- [ ] 5.1 Implement the touch input layer first, with input reset on `pointercancel`, `blur`, `visibilitychange` and `pagehide`; verify unit tests with synthetic Pointer Events: a cancelled joystick drag stops movement, a hidden page clears held buttons, two simultaneous touches (joystick + look) are tracked separately
- [ ] 5.2 Implement touch controls: left joystick, right-side drag look, pause, jump, crouch, catch, ghost up/down buttons, `touch-action: none`, no zoom/scroll/selection; verify manually on iOS Safari and Android Chrome over LAN, including a notification or app switch during a drag
- [ ] 5.3 Implement keyboard/mouse input with Pointer Lock, ghost up/down on Space/Shift, and the pause overlay (Esc or touch pause; the round keeps running; settings; leave room); verify manually on desktop Chrome and Firefox
- [ ] 5.4 Implement input mode detection and switching on first touch, best-effort fullscreen/landscape, and the portrait rotate hint; verify manually on a phone and a touch laptop or tablet
- [ ] 5.5 Implement look sensitivity and invert-Y settings saved in localStorage; verify a unit test for persistence and manually that values apply on reload

## 6. Gameplay screens and feedback

- [ ] 6.1 Implement the HUD: role, phase countdown from server deadlines, remaining hiders, catch cooldown indicator, seeker blackout during hiding, recommended-players hint; verify manually that two clients show the same countdown within 1 s
- [ ] 6.2 Implement catch attempts (click or button, ray from the camera at `eyePoint` up to 4 m, ignoring ghosts) and catch feedback (poof effect, message, counter, switch to ghost mode); verify manually in a 3-player session, including a crouched catch
- [ ] 6.3 Implement ghost mode visuals (all players visible, names through walls, other ghosts semi-transparent) and the restricted spectator screen; verify manually that ghosts are invisible to the living and that a second-tab late joiner sees no hiders
- [ ] 6.4 Implement the results screen (winner side or no winner, round points, leaderboard, caught/forfeited with times, host-only Next round / Back to lobby); verify manually across two rounds that rotation and scores match `round-lifecycle`

## 7. Hosting and release readiness

- [ ] 7.1 Add the `_headers` file with immutable caching for `/assets/*` and `no-cache` for `index.html`; verify with `npm run build && npx wrangler dev` and `curl -I` on both
- [ ] 7.2 Add `.github/workflows/deploy.yml` (main → `wrangler deploy`, GitHub environment `production` with required owner approval); verify `npx wrangler deploy --dry-run` succeeds in CI
- [ ] 7.3 Run a local end-to-end playtest with 4+ clients (two desktop browsers and two phones over LAN): two full rounds including a catch, a timeout win, a page reload, a hider phone lock that gets caught in grace, a late joiner and a host leaving; record results in the PR

## Workflow follow-up

- Owner reviews and approves the plan PR before implementation starts.
- Owner decides the license and the Cloudflare secrets setup, adds the secrets, and approves the first production deploy to `game.zifter.dev`; then smoke-test one round on desktop and phone.
- Archive the change with `openspec archive add-playable-mvp` after the implementation PR is merged and deployed.
