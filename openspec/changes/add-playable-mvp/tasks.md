# Tasks

## 1. Project scaffolding

- [ ] 1.1 Create `package.json` (ESM, Node 22+), strict `tsconfig.json`, `vite.config.ts` with `@cloudflare/vite-plugin`, `.gitignore`, `.nvmrc`; verify `npm ci && npm run typecheck && npm run build` succeeds on an empty game shell
- [ ] 1.2 Add `game.config.json` (`host: "<name>.zifter.dev"` placeholder) and `scripts/render-wrangler.mjs` that renders the custom-domain route and `vars.GAME_HOST` into `wrangler.jsonc` (design D14), with a `--check` mode; verify that changing the host and running `npm run config` updates only those fields, and that `--check` fails on a hand-edited host
- [ ] 1.3 Add Vitest for `src/shared` and `src/client`, and `@cloudflare/vitest-pool-workers` for `src/worker`; verify `npm test` runs one placeholder test in each pool
- [ ] 1.4 Add `.github/workflows/ci.yml` (PR + main: install, config check, typecheck, test, build); verify the workflow is green on the PR
- [ ] 1.5 Update README with project summary, `npm run dev` (including `--host` for phones), the hostname config and the OpenSpec workflow; verify the documented commands run as written

## 2. Early vertical slice (two clients)

- [ ] 2.1 Minimal shared protocol (`join`, `move`, `snapshot`), a minimal `Room` DO that accepts sockets and relays 10 Hz snapshots, and a client that renders a flat box floor, moves a capsule with WASD and draws the other player; verify manually that two browser windows (and one phone over LAN) see each other move smoothly through `npm run dev`, and record any protocol or interpolation surprises in the PR before group 4 builds on them
- [ ] 2.2 Add `scripts/bots.ts`: N headless WebSocket clients that join a room and walk, crouch and swing on scripted paths at real upload rates; verify that 9 bots plus one browser run in the slice for 5 minutes with no disconnects

## 3. Shared rules and map

- [ ] 3.1 Add `src/shared/constants.ts` with every timer, distance, limit and score value from the specs (scores marked provisional): 45 s, 180 s, 30 s grace, 2 min ticket, 10 min expiry, 5 s checkpoint, net reach 1.8 m, half-angle 45°, height band, wind-up 0.15 s, swing 0.25 s, miss cooldown 1 s, tolerances +0.3 m / +10°, 0.5 s movement credit, 2/4/10 players; verify a unit test asserts these values
- [ ] 3.2 Implement room code generation and normalization (24-letter alphabet, case-insensitive); verify unit tests for alphabet, length and normalization
- [ ] 3.3 Implement name sanitizing/deduplication, taken-color computation, and capacity with the creator's reserved place; verify unit tests for trimming, control characters, 16-char limit, duplicate suffixes, taken colors, and 9 non-ticket joins + reject the 10th while the ticket is live
- [ ] 3.4 Implement seeker rotation and scoring (forfeits: no points for the forfeiter, no catch points, all-caught bonus only when every hider was caught; aborted rounds score nothing); verify unit tests for every rotation, scoring, forfeit and abort scenario in `round-lifecycle`
- [ ] 3.5 Implement the deadline table and pure `advance(state, now)` (ordering: time, then grace expiries by join order, then phase end, then room expiry; end-condition check after each deadline; rest of the batch dropped after round end; keyed idempotent application; host succession; all-offline abort) and `nextAlarmAt(state)`; verify batch unit tests for each `round-lifecycle` "Simultaneous outcomes" scenario, plus: replaying a batch gives the same result, duplicate and late alarms are no-ops, a swing after the seeking deadline is rejected, host succession cases from `game-rooms`
- [ ] 3.6 Implement `viewFor(state, recipient)` for state messages, swing animations and catch effects (design D8); verify unit tests per role and phase: seeker in hiding gets no hiders, hiders see each other and the seeker, the living get no ghosts or spectators, restricted spectators get only the seeker and get catch messages without positions or effects, ghosts get everyone
- [ ] 3.7 Define the gray-box house map as AABB data with areas, spawn points (1 seeker, 10+ hiders) and bounds; verify a test that spawns are inside bounds, not inside boxes, and distinct
- [ ] 3.8 Implement capsule-vs-AABB movement with gravity, jump, crouch height and 0.3 m step-up, plus ghost free flight with vertical movement and bounds clamp; verify unit tests: wall stop/slide, stairs to the attic, crouch under a low gap, no double jump, ghost up/down through floors stops at bounds
- [ ] 3.9 Implement segment-vs-AABB line of sight and `sweep(seeker, yaw, hiders, map)` with five body sample points per hider (design D6); verify unit tests for every `seeker-tagging` volume and cover scenario: in front, behind, too far, two hiders at once, tolerance edge, thin wall, half behind a chair leg, visible part only outside the sector, under a table, crouched seeker
- [ ] 3.10 Implement the movement sanity check with elapsed-time credit capped at 0.5 s; verify unit tests: normal walk accepted, teleport rejected, teleport after 60 s idle rejected, out-of-bounds rejected
- [ ] 3.11 Define protocol v1 (`join` without token = fresh, `rejoin` with token = takeover, `move`, `swing`, `resync`, `color_taken`, close code 4001 "replaced", etc.) with server-side guards; verify unit tests that malformed and wrong-version messages are rejected

## 4. Worker and room server

- [ ] 4.1 Implement Worker routing: `POST /api/rooms`, `POST /api/rooms/lookup`, `GET /ws/:code`, 405 for GET on API paths, 4-letter deep link → `index.html`, 404 otherwise, Origin from `env.GAME_HOST` required on API and WebSocket; verify workers-pool tests for each route, 403 on foreign and missing Origin, 405 on GET, and that a different `GAME_HOST` changes the accepted Origin
- [ ] 4.2 Add the room-creation rate limit through the Rate Limiting binding behind a small interface; verify a workers-pool test with a mocked binding that reports "over limit" gets 429 and creates no room (no test depends on the real per-location limiter)
- [ ] 4.3 Implement `Room` storage and the single alarm: load state, checkpoint and `armedAt = getAlarm()` in `blockConcurrencyWhile`; call `advance()` first in `alarm()`, every socket handler, every tick and every RPC; write state only when its persisted part changed; call `setAlarm`/`deleteAlarm` only when `nextAlarmAt` differs from `armedAt`; verify DO tests: the phase ends with no traffic, a double `alarm()` advances once, an input after an overdue deadline sees the advanced phase, the room is deleted after expiry with no requests, and a write-count test (wrapped storage) shows 0 writes for 1,000 movement messages + 100 ticks with unchanged deadlines and at most 2 writes per phase change
- [ ] 4.4 Implement `create()` with the host ticket and reserved place, `lookup()` with taken colors, fresh join vs token takeover, epochs, stale-socket fencing with close 4001, profiles, capacity and grace periods; verify DO tests: creator with the ticket becomes host after 9 friends joined first, a 10th friend is rejected while the ticket is live, a reused ticket gives no host, an unused room is deleted after 2 min, `color_taken` on a race, takeover closes the old socket with 4001 and ignores its late move and close, a tokenless join from a second tab is a new player
- [ ] 4.5 Implement the round state machine on top of `advance()`: start rules (min 2), rotation, players in grace sit out at round start, restricted spectators for late joiners, catchable disconnected hiders, forfeits, seeker-loss and all-offline aborts, results; verify DO tests with the fast-rounds config for every `round-lifecycle` scenario
- [ ] 4.6 Implement the snapshot loop with `ensureLoop()`/`stopLoop()`, movement uploads with the capped-credit check, seeker freeze, corrections, attachment updates at most 1/s, the 5 s position checkpoint, the position write on disconnect, and all state messages built by `viewFor()`; verify DO tests: no messages in an idle lobby, exactly one loop after start + wake + rejoin, the seeker's welcome/rejoin in hiding has no hiders, a late joiner gets no hider states, about 12 checkpoint writes per minute of active round
- [ ] 4.7 Implement hibernation wake: rebuild connections from `getWebSockets()` and attachments, `advance()`, `ensureLoop()`, `resync` to live sockets; verify a DO test that simulates a wake mid-round: phase, deadlines and scores are kept, a stationary client receives `resync` and its reply becomes the accepted position
- [ ] 4.8 Implement cold restart: reconcile players without a live socket into grace at checkpoint or disconnect positions, and cold-abort when the checkpoint is missing or older than 15 s; verify DO tests that start a room from stored state only (no sockets, no in-memory state): players are in grace, a hider who does not return is catchable at the checkpoint position until grace ends, rejoining players resync, and a missing checkpoint aborts the round with no points
- [ ] 4.9 Implement swing handling (phase, role, cooldown, `sweep()`, multi-catch, miss cooldown vs hit recovery, swing broadcast and caught events via `viewFor()`); verify DO tests for the `seeker-tagging` server scenarios, including spam swinging and a restricted spectator receiving no catch position
- [ ] 4.10 Implement the per-connection message rate limit; verify a DO test that 100 messages in one second close the connection

## 5. Client core

- [ ] 5.1 Build the three.js scene from map data (gray materials per tag, phone-friendly renderer settings) and simple avatar meshes with name labels and a net for the seeker; verify manually that the house and avatars render on desktop and a phone
- [ ] 5.2 Early phone performance check: the debug scene with 10 avatars driven by `scripts/bots.ts` over the real network plus an on-screen FPS/frame-time meter; verify on the reference Android phone (Galaxy A52 class) and an iPhone 11 that a 3-minute run meets the `player-controls` mobile performance scenario, and record the numbers in the PR
- [ ] 5.3 Implement i18n (`ru`/`en` typed dictionaries, detection from browser languages, switch remembered in localStorage, message-code rendering); verify unit tests for detection order and that both dictionaries have the same keys
- [ ] 5.4 Implement the WebSocket client: fresh join vs `rejoin` with token and host ticket in sessionStorage, backoff reconnect up to 30 s, no auto-reconnect after close 4001 with "Open in another tab" and "Play here", server clock offset, "reconnecting" indicator, immediate full-state reply to `resync`; verify unit tests with a mock socket: reconnect, no retry after 4001, "Play here" sends `rejoin`, clock offset, resync reply while stationary
- [ ] 5.5 Implement start screen and lobby (create, lookup by code or link, name, color picker with taken colors and `color_taken` retry, player list, host badge, copy link from `location.origin`, start rules and the 4-player hint); verify manually in two browsers that create/join/start flows match `game-rooms` scenarios
- [ ] 5.6 Implement the local player controller with shared physics and movement upload (10 Hz cap, only on change or resync); verify a unit test for the upload throttle and manually that local movement matches the collision tests
- [ ] 5.7 Implement remote player interpolation (~100 ms delay, hold up to 250 ms on gaps) and correction handling; verify unit tests for the interpolation buffer
- [ ] 5.8 Implement role cameras (hider third-person with wall pull-in, seeker first-person with the net in view, ghost free-fly, restricted spectator view); verify manually that the hider camera never shows through walls and the net is visible during the swing

## 6. Controls

- [ ] 6.1 Implement the touch input layer first, with input reset on `pointercancel`, `blur`, `visibilitychange` and `pagehide`; verify unit tests with synthetic Pointer Events: a cancelled joystick drag stops movement, a hidden page clears held buttons, two simultaneous touches (joystick + look) are tracked separately, holding the net button gives one swing
- [ ] 6.2 Implement touch controls: left joystick, right-side drag look, pause, jump, crouch, large net button with cooldown display, ghost up/down, `touch-action: none`, no zoom/scroll/selection; verify manually on iOS Safari and Android Chrome over LAN, including a notification or app switch during a drag
- [ ] 6.3 Implement keyboard/mouse input with Pointer Lock, net on left mouse button or E (one swing per press), ghost up/down on Space/Shift, and the pause overlay (Esc or touch pause; the round keeps running; settings; leave room); verify manually on desktop Chrome and Firefox
- [ ] 6.4 Implement input mode detection and switching on first touch, best-effort fullscreen/landscape, and the portrait rotate hint; verify manually on a phone and a touch laptop or tablet
- [ ] 6.5 Implement look sensitivity and invert-Y settings saved in localStorage; verify a unit test for persistence and manually that values apply on reload

## 7. Gameplay screens and feedback

- [ ] 7.1 Implement the HUD: role, phase countdown from server deadlines, remaining hiders, net cooldown indicator, seeker blackout during hiding, recommended-players hint; verify manually that two clients show the same countdown within 1 s
- [ ] 7.2 Implement the net swing (wind-up and swing animations, `swing` sent at wind-up end with current yaw, remote swing animations) and catch feedback (poof effect, message, counter, switch to ghost mode); verify manually in a 3-player session: catches in front, misses behind, a two-hider catch, a hider half behind cover
- [ ] 7.3 Implement ghost mode visuals (all players visible, names through walls, other ghosts semi-transparent) and the restricted spectator screen; verify manually that ghosts are invisible to the living and that a second-tab late joiner sees no hiders and no catch positions
- [ ] 7.4 Implement the results screen (winner side or no winner, round points, leaderboard, caught/forfeited with times, host-only Next round / Back to lobby); verify manually across two rounds that rotation and scores match `round-lifecycle`

## 8. Hosting and release readiness

- [ ] 8.1 Add the `_headers` file with immutable caching for `/assets/*` and `no-cache` for `index.html`; verify with `npm run build && npx wrangler dev` and `curl -I` on both
- [ ] 8.2 Add `.github/workflows/deploy.yml` (main → `wrangler deploy`, GitHub environment `production` with required owner approval); verify `npx wrangler deploy --dry-run` succeeds in CI with the rendered config
- [ ] 8.3 Full-round phone test under live network load: one 225-second round (45 s hiding + 180 s seeking) with the reference Android phone as a player and 9 more clients (bots plus at least one more phone or browser) over Wi-Fi and again over mobile data; verify the phone keeps the mobile performance target for the whole round, snapshots keep arriving at about 10 Hz, and record FPS, frame times and snapshot gaps in the PR
- [ ] 8.4 Local end-to-end playtest with 4+ humans (two desktop browsers and two phones over LAN): two full rounds including a net catch, a two-hider swing, a timeout win, a page reload, a hider phone lock caught in grace, a duplicated tab (4001 + "Play here"), a late joiner, a host leaving, and a server restart mid-round (`wrangler dev` restart); record results in the PR

## Workflow follow-up

- Owner reviews and approves the plan PR before implementation starts.
- Owner picks the game name and sets the hostname in `game.config.json`, decides the license and the Cloudflare secrets setup, adds the secrets, and approves the first production deploy to `<name>.zifter.dev`; then smoke-test one round on desktop and phone.
- Archive the change with `openspec archive add-playable-mvp` after the implementation PR is merged and deployed.
