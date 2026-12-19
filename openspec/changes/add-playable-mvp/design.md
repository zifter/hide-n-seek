# Design: First playable version

## Context

Greenfield repository (README only). See proposal.md for motivation and scope, and the spec
deltas under `specs/` for behavior. Constraints that shape the design:

- Hosting must reuse the owner's Cloudflare setup: a separate Worker on a custom subdomain, the
  same pattern as `feed.zifter.dev` (wrangler, `custom_domain` route, `workers_dev: false`).
- The project stays on the Workers Free plan (owner decision). See D13 for the budget.
- Friends-only game: "good enough" cheat resistance, not competitive anti-cheat.
- Phones are first-class in the first release.

## Goals / Non-Goals

**Goals:**
- One Worker and one repository; `npm run dev` runs client and server together locally.
- The room server is authoritative for everything that decides the outcome (phases, roles,
  catches, scores); clients own only the feel of their own movement.
- Game rules (timers, ranges, scoring, rotation, collision, line of sight) are pure functions in
  a shared module, unit-tested once and used by both sides.
- Room logic is correct under hibernation, eviction, late or duplicate alarms, and reconnects.
- Stay inside free-plan limits for a few evening sessions a week.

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
  abstraction for the room code, can be adopted later without protocol changes).

### D2. One idempotent alarm for all deadlines; advance before input
The room has several kinds of deadline: the current phase end, each player's grace expiry, the
host-ticket and unjoined-room expiry, and the empty-room expiry. They are all stored in room
state, and the DO keeps **one** storage alarm set to the earliest of them.

All time-based logic goes through one pure function, `advance(state, now)`. It applies every
deadline with `at <= now` in deadline order (ties: grace expiries, then phase end, then room
expiry) and returns the new state plus the events to send. It is called:
1. in `alarm()`;
2. at the start of every `webSocketMessage`, `webSocketClose` and RPC (`create`, `lookup`),
   before the input is handled, so an overdue phase is always closed first (a catch after
   the seeking deadline is rejected even if the alarm has not fired yet);
3. once when the object starts or wakes.

After each call the room writes the state (if changed) and re-arms the alarm to the new
earliest deadline (`deleteAlarm` when none). Idempotency: each deadline is keyed by
`(roundId, kind, subject)`. Applying a deadline removes it from state in the same write that
records its effect. A late, early, or duplicate `alarm()` therefore finds nothing to do or
only the real remaining deadlines. An alarm that fires early just re-arms.
- Alternatives: `setTimeout` per deadline (lost on eviction and hibernation); separate alarms
  per kind (a DO has only one alarm, so a multiplexer is needed anyway).

### D3. Hibernation in idle states, one snapshot loop in active phases
The room uses the WebSocket Hibernation API (`ctx.acceptWebSocket`, `webSocketMessage`) so a
room in the lobby or on the results screen costs no duration. In the hiding and seeking phases a
10 Hz `setInterval` broadcasts snapshots. The pending timer keeps the object in memory during a
round, and the loop stops at round end so the room can hibernate again.

The loop is owned by one `ensureLoop()` / `stopLoop()` pair that holds a single interval
handle. `ensureLoop()` is a no-op if the handle exists, and it is called after every
`advance()` whose result is an active phase, including after a wake. This gives exactly one
loop, whatever path woke the object. Each tick also calls `advance(now)` first, so a deadline
that passes between alarms is applied at tick resolution.

### D4. Wake and restart protocol
In-memory state is lost on hibernation and eviction. On start or wake, the constructor (inside
`blockConcurrencyWhile`) does the following:
1. Load room state from storage.
2. Rebuild the connection table from `ctx.getWebSockets()` and each socket's
   `deserializeAttachment()`: `{ playerId, epoch, lastPos, lastPosAt, posture }`.
3. Run `advance(now)`, then `ensureLoop()` if the phase is active.
4. Send every current socket a `resync` request. Clients answer at once with a full movement
   state, even when standing still. Until the answer arrives, the server uses `lastPos` from the
   attachment. A disconnected hider in grace keeps the position from their last attachment
   update.

Attachments are updated with the last accepted position at most once per second per player.
That is an in-memory write, not a storage write. Positions are never written to storage (D13).

**Fencing stale sockets.** Each join or rejoin increments the player's `epoch` in room state and
stores it in the new socket's attachment. The old socket is closed with code 4001 "replaced".
Any message or close event from a socket whose attachment epoch is not the player's current
epoch is ignored. A late close of a replaced socket therefore never starts a grace period, and
a second tab cannot move the player.

### D5. Client-authoritative movement with server sanity checks
Each client simulates its own avatar locally (instant response, no rubber-banding on mobile
networks) and uploads position, yaw/pitch and posture. The server checks the move against
`maxSpeed * min(now - lastPosAt, 0.5 s) + tolerance` and the bounds. The 0.5 s cap means
standing still does not bank movement for a later teleport. It also checks the seeker freeze
during hiding. Owner decision: this level of protection is enough for the MVP. Walls are not
checked on the server.
- Alternative: server-authoritative inputs with client prediction and reconciliation (needs a
  server physics step and reconciliation code; too much for a friends game MVP).

### D6. Catch validation uses shared eye points and line of sight
`eyePoint(pos, posture)` lives in the shared module (standing and crouched eye heights). In the
seeker's first-person view the camera sits exactly at `eyePoint`, and the catch ray starts at
the camera, so the client and server use the same origin. The client sends
`catch { targetId | null }`. The server re-checks:
- phase, role and cooldown;
- that the target is a hider in play (connected or in grace);
- that the distance from the seeker's eye point to the target capsule is at most 4 m + 0.75 m;
- that the segment from the seeker's eye point to the target's head point or capsule center is
  not blocked by the map boxes (slab test over a few hundred boxes).
No history rewind: the tolerance covers about 100 ms of latency at walking speed.

### D7. Map as shared data: axis-aligned boxes only
The map is a TypeScript data module: a list of AABBs (walls, floors, furniture, stair steps)
with material tags, plus spawn points and bounds. The client builds three.js meshes from it.
Collision is capsule-vs-AABB with an automatic step-up of 0.3 m, so stairs are plain steps and
no ramp or mesh collision is needed. The server uses the same boxes for line of sight and bounds.
- Alternatives: glTF level + `three-mesh-bvh` (needed later for art; the box list stays the
  gameplay source of truth and art becomes visual only); a physics engine (Rapier): heavy
  WASM on phones and not needed for boxes.

### D8. Protocol and per-recipient views
Messages are `{ v: 1, t: "<type>", ... }`, a TypeScript discriminated union in
`src/shared/protocol.ts`, validated on the server with hand-written guards. Snapshots use
compact arrays with positions rounded to centimeters (~6 KB/s per client at 10 players).
User-visible server events are message codes plus params (spec: game-localization).

Main messages: client → server `join`, `rejoin`, `setProfile`, `start`, `nextRound`,
`toLobby`, `move`, `catch`; server → client `welcome`, `roomState`, `phase`, `snapshot`,
`resync`, `caught`, `correction`, `results`, `error`.

Every message that carries player states (`welcome`, rejoin `welcome`, `roomState`, `snapshot`)
is built by one function, `viewFor(state, recipient)`, so the filtering rules in
realtime-sync are written once and tested once:
- seeker in hiding: seeker only;
- seeker in seeking and hiders in play: seeker plus hiders in play, including those in grace
  (hiders see each other);
- caught ghosts: everyone;
- restricted spectators (late joiners): seeker only, plus timer and scores, until the round
  ends. This stops a hider from scouting with a second tab.

### D9. Room state persistence
Room state is stored as one JSON value in the DO's SQLite-backed storage: players, profiles,
scores, rotation index, phase, the deadline table, the caught and forfeited lists, reconnect
token hashes, epochs and the host ticket hash. It is written only when something changes,
never for movement. After an eviction or deploy, all sockets are gone. Clients rejoin with their
tokens, `advance()` applies anything that went overdue, and the resync request (D4) restores
positions.

### D10. Room creation, host ticket and lookup
- `POST /api/rooms`: rate-limited per IP with the Workers Rate Limiting binding. It generates a
  code from 24 letters (no I or O; 331,776 codes) and calls the room's `create()` RPC, which
  refuses if the room has state. The Worker retries up to 5 times. `create()` stores a hash of a
  random one-use host ticket with a 2-minute deadline and returns `{ code, hostTicket }`. The
  client keeps the ticket in sessionStorage for that code and sends it in `join`. The first
  `join` with a matching ticket becomes host, and the ticket hash is deleted in the same write.
- `POST /api/rooms/lookup` with `{ code }` returns `{ exists, phase, playerCount,
  takenColors }`. It is a POST because browsers may omit `Origin` on same-origin GETs, so the
  Origin check would not be reliable. The join form uses `takenColors`; the server still
  decides at join time and answers `color_taken` with fresh taken colors on a race.
- `GET /ws/:code` upgrades to the DO. Every API and WebSocket request needs an `Origin` header
  equal to the game origin. GETs on API paths return 405.

The rate-limit binding counts per Cloudflare location. Tests replace the binding with a mock
that returns "over limit" on demand; they do not try to trip the real limiter.

### D11. Static assets and routing
Workers Static Assets serve `dist/client` first. Requests that match no asset reach the Worker,
which handles `/api/*` and `/ws/*`, serves `index.html` for `/^\/[A-Za-z]{4}$/` deep links, and
returns 404 otherwise. Vite emits hashed files under `/assets/`, served with
`Cache-Control: public, max-age=31536000, immutable` via an `_headers` file; `index.html` gets
`no-cache`. Static files never invoke the Worker, so they do not count as requests.

### D12. Client, tooling, layout and CI/CD
- `@cloudflare/vite-plugin` runs the Worker and DO inside the Vite dev server, so one
  `npm run dev` serves client, API and WebSockets with HMR, and `vite build` outputs both
  bundles for `wrangler deploy`. `npm run dev -- --host` lets phones on the LAN join.
- Tests: Vitest for `src/shared` and client logic; `@cloudflare/vitest-pool-workers` for the
  Worker and room DO, with an injectable clock and a fast-rounds config. DO tests drive
  `alarm()` and simulate eviction directly.
- Client modules, no framework:
  - `net/`: socket, reconnect, clock offset, resync reply.
  - `game/`: scene from map data, avatars, interpolation, local controller, role cameras,
    catch ray.
  - `input/`: keyboard/mouse with Pointer Lock, and touch as a DOM overlay with Pointer Events
    and `touch-action: none`. It resets all input on `pointercancel`, `blur`,
    `visibilitychange` and `pagehide`. Both produce one `InputState` per frame.
  - `ui/`: DOM screens.
  - `i18n/`: typed `ru`/`en` dictionaries.
- Phone rendering: no shadows, `devicePixelRatio` capped at 2, instanced furniture boxes. The
  reference device for the 30 fps target is a mid-range Android phone of the Snapdragon
  720G / Galaxy A52 class. An iPhone 11 is the iOS check. Performance is measured early, with
  10 simulated avatars, before gameplay work builds on the renderer.
- Layout: `src/shared/` (protocol, constants, map, physics, los, rules, roomCode, view),
  `src/worker/` (`index.ts` routing, `room.ts`), `src/client/`, `test/`,
  `.github/workflows/ci.yml`, and `.github/workflows/deploy.yml`.
- `wrangler.jsonc`: name `hide-n-seek`, `workers_dev: false`, `preview_urls: false`,
  `routes: [{ pattern: "game.zifter.dev", custom_domain: true }]`, DO binding `ROOMS` → class
  `Room` with migration `new_sqlite_classes: ["Room"]`, a rate-limit binding and an assets
  binding. The deploy job runs in the GitHub environment `production`, which needs owner
  approval.

### D13. Free-plan budget
The Workers Free plan limits are separate counters. All of them must hold:

| Limit (per day) | Use per full hour (10 players, active round) | Full-room hours/day |
|---|---|---|
| 100k Worker + DO requests | 10 × 10 uploads/s × 3600 = 360k WS messages ÷ 20 = **18k** requests | ~5.5 |
| 13,000 GB-s DO duration | 128 MB × 3600 s = **450 GB-s** (the snapshot loop keeps the object awake) | ~28 |
| 100k SQLite rows written | about 5-10 rows per state change × a few hundred changes/h = **≤ 3k** | > 30 |
| 5M SQLite rows read | state loaded on wake only | not a limit |

Uploads happen only on change, so real use is lower than this worst case. Lobby and results time
is almost free (hibernation). Requests are the binding limit: about 5 hours of a full room per
day. Static assets do not count (D11). Owner decision: stay on Free. If a session hits the limit,
new requests fail until the daily reset (00:00 UTC), and the fix would be the Paid plan.

## Risks / Trade-offs

- [Free-plan request cap hit during a long session] → movement sent only on change, 10 Hz cap,
  and the budget is checked in Workers analytics after the first playtest.
- [Client-authoritative movement allows wall hacks and small speed hacks] → speed (with capped
  credit) and bounds checks on the server. Accepted for a friends game.
- [Catches feel unfair under latency] → shared eye point, 0.75 m tolerance, crosshair
  feedback. Values live in shared constants and are tuned at the playtest.
- [Alarm and wake bugs (double transitions, lost deadlines, two loops)] → all time logic is in
  pure `advance()` with unit tests for duplicate, late and overdue deadlines. DO tests cover
  eviction and wake.
- [Mobile browsers differ on fullscreen, orientation lock and touch cancellation (iOS Safari
  has no orientation lock)] → best effort with a rotate hint, input reset on every interruption
  event, and tests on one iOS and one Android device.
- [10 avatars too heavy for mid-range phones] → measured early with simulated avatars (tasks
  group 4) before features pile on.
- [DO restart mid-round (deploy) disconnects everyone] → state persisted on every change;
  clients rejoin, then resync. Deploys are avoided during play.
- [Provisional scoring feels off] → values in shared constants; revisit after playtests.

## Migration Plan

Greenfield, no data migration. Rollout:
1. Merge with CI green. The deploy job waits for owner approval in the `production`
   environment.
2. Owner adds Cloudflare secrets for the deploy job and approves the first deploy. Cloudflare
   creates the `game.zifter.dev` DNS record from the custom domain route.
3. Smoke test: create a room on desktop, join from a phone, play one round.
Rollback: `wrangler rollback` to the previous version, or remove the custom domain route to take
the game offline. No other site is affected.

## Open Questions

None that block implementation. Two owner decisions are tracked in the proposal: the license
for the public repo, and the Cloudflare secrets setup for the deploy job.
