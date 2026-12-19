# Design: First playable version

## Context

Greenfield repository (README only). See proposal.md for motivation and scope, and the spec
deltas under `specs/` for behavior. Constraints that shape the design:

- Hosting must reuse the owner's Cloudflare setup: a separate Worker on a custom subdomain, the
  same pattern as `feed.zifter.dev` (wrangler, `custom_domain` route, `workers_dev: false`).
- Workers Free plan: 100k requests/day (incoming WebSocket messages count 20:1),
  13,000 GB-s/day of Durable Object duration, SQLite-backed Durable Objects only.
- Friends-only game: "good enough" cheat resistance, not competitive anti-cheat.
- Phones are first-class in the first release.

## Goals / Non-Goals

**Goals:**
- One Worker and one repository; `npm run dev` runs client and server together locally.
- The room server is authoritative for everything that decides the outcome (phases, roles,
  catches, scores); clients own only the feel of their own movement.
- Game rules (timers, ranges, scoring, rotation, collision, line of sight) are pure functions in
  a shared module, unit-tested once and used by both sides.
- Stay well inside free-plan limits for a few evening sessions a week.

**Non-Goals:**
- Server-side physics simulation or lag compensation with history rewind.
- Horizontal scaling beyond one Durable Object per room; rooms over 10 players.
- Asset pipeline for glTF models (comes with the art change).

## Decisions

### D1. Cloudflare Worker + one Durable Object per room
`env.ROOMS.idFromName(code)` gives every room its own single-threaded instance holding all
sockets, which is exactly the "one authoritative game server per room" shape.
- Alternatives: Colyseus or a Node server on a VPS/Fly (separate hosting, deploy and monitoring,
  always-on cost); PartyKit/`partyserver` (thin wrapper over the same DO API; not worth the extra
  abstraction for ~400 lines of room code, can be adopted later without protocol changes).

### D2. Hibernation in idle states, in-memory tick loop in active phases
The room uses the WebSocket Hibernation API (`ctx.acceptWebSocket`, `webSocketMessage`) so that a
room in the lobby or on the results screen costs no duration. During hiding and seeking phases
the room runs a `setInterval` at 10 Hz that broadcasts snapshots; the pending timer keeps the
object in memory while a round runs, and the loop stops at round end so it can hibernate again.
Phase deadlines are stored in DO storage and backed by a storage alarm, so phase transitions
still happen after an eviction.
- Budget: one active room is about 0.125 GB x 3600 s = 450 GB-s per hour, so about 28
  room-hours/day of duration. Requests: 10 players x up to 10 uploads/s = 360k messages/hour
  = 18k billed requests/hour, so about 5 hours of a full room per day. Clients send movement
  only on change, so typical use is lower. If evenings get longer, the fix is the $5 Workers
  Paid plan, not a redesign.
- Alternative: a storage alarm per tick (alarms have per-invocation cost and coarse timing).

### D3. Client-authoritative movement with server sanity checks
Each client simulates its own avatar locally (instant response, no rubber-banding on mobile
networks) and uploads position, yaw/pitch and posture. The server checks speed and bounds
(spec: realtime-sync) and the seeker freeze during hiding. Everything that decides the outcome
(phases, catches, scores) is server-side.
- Alternative: server-authoritative inputs with client prediction and reconciliation. It is
  more robust against cheating, but needs a server physics step and reconciliation code, which
  is too much for a friends game MVP.

### D4. Catch validation uses server-known positions and shared line-of-sight
The client casts its ray against rendered avatars (for feedback and target choice) and sends
`catch { targetId | null }`. The server re-checks phase, role, cooldown, distance (4 m +
0.75 m tolerance for ~100 ms of latency at walking speed) and an eye-to-eye segment test against
the map's box list (slab test, a few hundred boxes, microseconds). No history rewind: the
tolerance covers normal latency, and a rare "I clearly clicked him" miss is acceptable.

### D5. Map as shared data: axis-aligned boxes only
The map is a TypeScript data module: a list of AABBs (walls, floors, furniture, stair steps)
with material tags, plus spawn points and bounds. The client builds three.js meshes from it.
Collision is capsule-vs-AABB with an automatic step-up of 0.3 m, so stairs are plain steps and
no ramp or mesh collision is needed. The server uses the same boxes for line of sight and bounds.
- Alternatives: glTF level + `three-mesh-bvh` (needed later for art; would require the server to
  load geometry too, so the box list stays the gameplay source of truth and art becomes visual
  only); a physics engine (Rapier) — heavy WASM on phones, unnecessary for boxes.

### D6. Protocol: versioned JSON over one WebSocket
Messages are `{ v: 1, t: "<type>", ... }`, defined as a TypeScript discriminated union in
`src/shared/protocol.ts` and validated on the server with hand-written guards (no runtime schema
library). Snapshots use compact arrays with positions rounded to centimeters; about 10 players x
~60 bytes x 10 Hz is ~6 KB/s per client, so binary encoding is not needed now. User-visible
server events are message codes plus params (spec: game-localization).

Main messages: client → server `join`, `rejoin`, `setProfile`, `start`, `nextRound`,
`toLobby`, `move`, `catch`; server → client `welcome`, `roomState`, `phase`, `snapshot`,
`caught`, `correction`, `results`, `error`.

### D7. Room state persistence
The DO keeps room state (players, profiles, scores, rotation index, current phase and
deadlines, caught list, reconnect tokens) in its SQLite-backed storage and writes it on every
state change except movement. Positions live only in memory. After a restart (deploy, eviction)
clients reconnect with their token and their next `move` message becomes the accepted position
(still bounds-checked). An alarm deletes the room 10 minutes after the last disconnect.

### D8. Room codes and creation
`POST /api/rooms` (rate-limited per IP with the Workers Rate Limiting binding, like zifter-site)
generates a code from 24 letters (A-Z without I and O; 331,776 codes) and calls the room's
`create()` RPC, which refuses if the room already has state; the Worker retries up to 5 times.
`GET /api/rooms/:code` calls `exists()`. `GET /ws/:code` upgrades to the DO. All three check the
Origin header.

### D9. Static assets and routing
Workers Static Assets serve `dist/client` first; requests that match no asset reach the Worker,
which handles `/api/*`, `/ws/*`, serves `index.html` for `/^\/[A-Za-z]{4}$/` deep links, and
returns 404 otherwise. Vite emits hashed files under `/assets/`, served with
`Cache-Control: public, max-age=31536000, immutable` via an `_headers` file; `index.html` gets
`no-cache`. This avoids a Worker invocation per static file.

### D10. Tooling and local development
- `@cloudflare/vite-plugin` runs the Worker and DO inside the Vite dev server, so one
  `npm run dev` serves client, API and WebSockets with HMR, and `vite build` outputs client and
  Worker bundles for `wrangler deploy`. Alternative: Vite plus a separate `wrangler dev` with a
  proxy (two processes, more config).
- `npm run dev -- --host` lets phones on the LAN join for touch testing.
- Tests: Vitest for `src/shared` and client logic; `@cloudflare/vitest-pool-workers` for the
  Worker and room DO with an injectable clock and a `FAST_ROUNDS` test config (seconds instead
  of minutes).

### D11. Client architecture
Plain TypeScript modules, no framework:
- `net/` WebSocket client with reconnect and backoff, a message dispatcher, server clock offset.
- `game/` three.js scene from map data, avatar meshes (colored capsule + ears + name sprite),
  interpolation buffer for remote players, local player controller using shared physics, role
  cameras, catch ray and effects.
- `input/` keyboard/mouse with Pointer Lock; touch controls as DOM overlay (left joystick zone,
  right look zone, buttons) with Pointer Events and `touch-action: none`. Both produce one
  `InputState` per frame, so the game loop does not know the device.
- `ui/` DOM screens (start, lobby, HUD, pause, results) and `i18n/` with `ru.ts`/`en.ts`
  dictionaries typed so missing keys fail the typecheck.
- Rendering budget for phones: no shadows by default, `devicePixelRatio` capped at 2,
  instanced furniture boxes where possible; target 60 fps on a mid-range phone.

### D12. Repository layout and CI/CD
```
index.html, vite.config.ts, wrangler.jsonc, tsconfig.json, package.json
src/shared/   protocol, constants, map/house.ts, physics, los, rules (rotation, scoring), roomCode
src/worker/   index.ts (routing, origin, rate limit), room.ts (Room Durable Object)
src/client/   main.ts, net/, game/, input/, ui/, i18n/
test/         workers-pool integration tests
.github/workflows/ci.yml       PRs and main: typecheck, test, build
.github/workflows/deploy.yml   main: wrangler deploy, GitHub environment "production"
```
`wrangler.jsonc`: name `hide-n-seek`, `workers_dev: false`, `preview_urls: false`,
`routes: [{ pattern: "game.zifter.dev", custom_domain: true }]`, DO binding `ROOMS` →
class `Room` with migration `new_sqlite_classes: ["Room"]`, rate limit binding, assets binding.
The `production` environment needs the owner's approval, so merges do not deploy until approved.

## Risks / Trade-offs

- [Free-plan request cap hit during a long session] → movement sent only on change, 10 Hz
  cap; Workers analytics checked after the first playtest; fallback is Workers Paid ($5/month).
- [Client-authoritative movement allows speed/wall hacks] → speed and bounds checks on the
  server; walls are not checked on the server in MVP (acceptable for friends; noted for later).
- [Catches feel unfair under latency] → 0.75 m tolerance and crosshair feedback; tune after
  playtest, all values in shared constants.
- [Mobile browsers differ on fullscreen, orientation lock and pointer events (iOS Safari has no
  orientation lock and limited fullscreen)] → treat fullscreen/orientation as best-effort with a
  rotate hint; test on one iOS and one Android device before calling the MVP done.
- [DO restart mid-round (deploy) disconnects everyone] → state persisted on every change;
  clients auto-reconnect; deploys avoided during play.
- [Box-only map looks dull] → accepted for MVP; art change replaces visuals only, keeping the
  box list as gameplay geometry.

## Migration Plan

Greenfield, no data migration. Rollout:
1. Merge with CI green; the deploy job waits for owner approval in the `production`
   environment.
2. Owner adds `CLOUDFLARE_API_TOKEN` (Workers + DO + custom domain edit) and
   `CLOUDFLARE_ACCOUNT_ID` secrets and approves the first deploy; Cloudflare creates the
   `game.zifter.dev` DNS record from the custom domain route.
3. Smoke test: create room on desktop, join from a phone, play one round.
Rollback: `wrangler rollback` to the previous version, or remove the custom domain route to
take the game offline. No other site is affected.

## Open Questions

- Exact movement constants (walk/crouch speed, jump height, avatar size, camera distance) —
  start from the values in `src/shared/constants.ts` and tune at the first playtest.
- Palette colors and their names in both languages.
