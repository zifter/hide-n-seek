# Tasks

## 1. Project scaffolding

- [ ] 1.1 Create `package.json` (ESM, Node 22+), strict `tsconfig.json`, `vite.config.ts` with `@cloudflare/vite-plugin`, `wrangler.jsonc` per design D12 (no deploy yet), `.gitignore`, `.nvmrc`; verify `npm ci && npm run typecheck && npm run build` succeeds on an empty game shell
- [ ] 1.2 Add Vitest for `src/shared` and `src/client`, and `@cloudflare/vitest-pool-workers` for `src/worker`; verify `npm test` runs one placeholder test in each pool
- [ ] 1.3 Add `.github/workflows/ci.yml` (PR + main: install, typecheck, test, build); verify the workflow is green on the PR
- [ ] 1.4 Update README with project summary, `npm run dev` (including `--host` for phones) and the OpenSpec workflow; verify the documented commands run as written

## 2. Shared rules and map

- [ ] 2.1 Add `src/shared/constants.ts` with every timer, distance, limit and score value from the specs; verify a unit test asserts the spec values (45 s, 180 s, 4 m, 0.75 m, 1.5 s, 10 players, 30 s reconnect, 10 min expiry)
- [ ] 2.2 Implement room code generation and normalization (24-letter alphabet, case-insensitive); verify unit tests for alphabet, length and normalization
- [ ] 2.3 Implement name sanitizing/deduplication and color availability; verify unit tests for trimming, control characters, 16-char limit and duplicate suffixes
- [ ] 2.4 Implement seeker rotation and scoring as pure functions; verify unit tests for the rotation and scoring scenarios in `round-lifecycle`
- [ ] 2.5 Define the gray-box house map as AABB data with areas, spawn points (1 seeker, 10+ hiders) and bounds; verify a test that spawns are inside bounds, not inside boxes, and distinct
- [ ] 2.6 Implement capsule-vs-AABB movement with gravity, jump, crouch height and 0.3 m step-up; verify unit tests: wall stop/slide, climbing stairs to the attic, crouching under a low gap, no double jump
- [ ] 2.7 Implement segment-vs-AABB line of sight and catch-distance check; verify unit tests: clear sight, wall in between, distance at and above 4.75 m
- [ ] 2.8 Define protocol v1 message types and server-side guards in `src/shared/protocol.ts`; verify unit tests that malformed and wrong-version messages are rejected

## 3. Worker and room server

- [ ] 3.1 Implement Worker routing: `POST /api/rooms`, `GET /api/rooms/:code`, `GET /ws/:code`, 4-letter deep link → `index.html`, 404 otherwise, Origin check, room-creation rate limit; verify workers-pool tests for each route, 403 on foreign Origin and 429 on the 11th creation
- [ ] 3.2 Implement the `Room` Durable Object with hibernatable WebSockets, `create()`/`exists()`, join/rejoin with reconnect tokens, profiles, capacity, host handover and room state persistence; verify integration tests for create, unknown code, full room, duplicate names/colors, reconnect within 30 s, removal after 30 s and host handover
- [ ] 3.3 Implement the round state machine (lobby → hiding → seeking → results) with stored deadlines, alarm-backed transitions, seeker rotation, late joiners as ghosts, end conditions and scoring; verify integration tests with fast-round config covering every `round-lifecycle` scenario
- [ ] 3.4 Implement the 10 Hz snapshot loop in active phases only, movement upload handling with speed/bounds checks, seeker freeze and corrections, and role-based snapshot filtering; verify integration tests: no messages in idle lobby, teleport correction, seeker gets no hider states while hiding, living players get no ghost states
- [ ] 3.5 Implement catch validation (phase, role, target state, distance, line of sight, cooldown) and catch broadcast; verify integration tests for every `seeker-tagging` scenario
- [ ] 3.6 Implement per-connection message rate limit and empty-room expiry after 10 minutes; verify integration tests for flood close and expiry
- [ ] 3.7 Verify a DO restart mid-round: integration test evicts the object, clients rejoin by token, and the round continues with the same phase, deadlines and scores

## 4. Client core

- [ ] 4.1 Implement i18n (`ru`/`en` typed dictionaries, detection from browser languages, switch remembered in localStorage, message-code rendering); verify unit tests for detection order and that both dictionaries have the same keys
- [ ] 4.2 Implement the WebSocket client (join/rejoin, token in sessionStorage, backoff reconnect up to 30 s, server clock offset, "reconnecting" indicator); verify unit tests with a mock socket for reconnect and clock offset
- [ ] 4.3 Implement start screen and lobby (create, join by code or link, name, color picker with taken colors, player list, host badge, copy link, start button rules); verify manually in two browsers that create/join/start flows match `game-rooms` scenarios
- [ ] 4.4 Build the three.js scene from map data (lighting, gray materials per tag, phone-friendly renderer settings) and avatar meshes with name labels; verify manually that the house, all areas and avatars render on desktop and a phone
- [ ] 4.5 Implement the local player controller with shared physics and movement upload (10 Hz cap, only on change); verify unit test for the upload throttle and manually that local movement matches collision tests
- [ ] 4.6 Implement remote player interpolation (~100 ms delay, hold up to 250 ms on gaps) and correction handling; verify unit tests for the interpolation buffer
- [ ] 4.7 Implement role cameras (hider third-person with wall pull-in, seeker first-person with crosshair, ghost free-fly); verify manually that the hider camera never shows through walls in tight corners

## 5. Controls

- [ ] 5.1 Implement keyboard/mouse input with Pointer Lock and the Esc pause overlay (round continues, settings, leave room); verify manually on desktop Chrome and Firefox
- [ ] 5.2 Implement touch controls: left virtual joystick, right-side drag look, jump/crouch/catch buttons, multi-touch at once, `touch-action: none`, no zoom/scroll/selection; verify manually on one iOS Safari and one Android Chrome device over LAN
- [ ] 5.3 Implement input mode detection and switching on first touch, best-effort fullscreen/landscape, and the portrait rotate hint; verify manually on a phone and a touch laptop or tablet
- [ ] 5.4 Implement look sensitivity and invert-Y settings saved in localStorage; verify unit test for persistence and manually that values apply on reload

## 6. Gameplay screens and feedback

- [ ] 6.1 Implement the HUD: role, phase countdown from server deadlines, remaining hiders, catch cooldown indicator, seeker blackout during hiding; verify manually that two clients show the same countdown within 1 s
- [ ] 6.2 Implement catch attempts (click or button, crosshair ray up to 4 m ignoring ghosts) and catch feedback (poof effect, message, counter, switch to ghost mode); verify manually in a 3-player session
- [ ] 6.3 Implement ghost mode visuals (all players visible, names through walls, other ghosts semi-transparent); verify manually that ghosts are invisible on seeker and hider screens
- [ ] 6.4 Implement the results screen (winner side, round points, leaderboard, catch times, host-only Next round / Back to lobby); verify manually across two rounds that rotation and scores match `round-lifecycle`

## 7. Hosting and release readiness

- [ ] 7.1 Add the `_headers` file with immutable caching for `/assets/*` and `no-cache` for `index.html`; verify with `npm run build && npx wrangler dev` and `curl -I` on both
- [ ] 7.2 Add `.github/workflows/deploy.yml` (main → `wrangler deploy`, GitHub environment `production` with required owner approval); verify with `npx wrangler deploy --dry-run` in CI that the bundle and config are valid
- [ ] 7.3 Run a local end-to-end playtest: 3+ clients (two desktop browsers and a phone over LAN) play two full rounds including a catch, a timeout win, a page reload and a late joiner; record results in the PR

## Workflow follow-up

- Owner reviews and approves the plan PR before implementation starts.
- Owner adds `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets and approves the first production deploy to `game.zifter.dev`; then smoke-test one round desktop + phone.
- Archive the change with `openspec archive add-playable-mvp` after the implementation PR is merged and deployed.
