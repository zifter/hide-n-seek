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
deadline with `at <= now` in deadline order (ties: grace expiries by join order, then phase end,
then room expiry). It checks the round end conditions after each one. Once the round has ended,
the remaining deadlines in the batch that belong to that round are dropped. It returns the new
state plus the events to send. It is called:
1. in `alarm()`;
2. at the start of every `webSocketMessage`, `webSocketClose` and RPC (`create`, `lookup`),
   before the input is handled, so an overdue phase is always closed first (a catch after
   the seeking deadline is rejected even if the alarm has not fired yet);
3. once when the object starts or wakes.

**Write budget guard.** Every `setAlarm` and every `put` is billed as a SQLite row write. A
naive re-arm after every input (~100 moves/s plus 10 ticks/s) would cost ~396k writes per hour
and use up the Free plan's 100k/day in about 15 minutes. So the room keeps `armedAt` (the
alarm time it last set) in memory, restored with `getAlarm()` on start. After `advance()` or any
input that changes state, it computes `nextAt = earliest deadline` and calls `setAlarm` or
`deleteAlarm` only if `nextAt !== armedAt`. A fired alarm is consumed by the platform, so
`alarm()` sets `armedAt = null` before it calls `advance()`. The guard then always re-arms for
the next deadline instead of assuming the old alarm is still set. Movement and ticks normally
change no deadline, so they cause no writes. The state itself is written only when the persisted
part changes (D9). A DO test counts storage writes through a wrapped storage object, grouped by
key:
- zero non-checkpoint writes for 1,000 movement messages and 100 ticks with unchanged
  deadlines;
- checkpoint writes are counted separately and must be exactly one per 5 s of active round;
- at most 2 non-checkpoint writes per phase change;
- after an alarm fires and is consumed, the next deadline is re-armed. Idempotency: each deadline is keyed by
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
There are two cases. **Hibernation wake**: sockets are still open, and their attachments survive.
**Cold restart** (eviction, deploy, crash): every socket is closed, and attachments and memory
are gone. On start, the constructor (inside `blockConcurrencyWhile`) does the following:
1. Load room state, the position checkpoint and `armedAt = getAlarm()` from storage.
2. Rebuild the connection table from `ctx.getWebSockets()` and each socket's
   `deserializeAttachment()`: `{ playerId, epoch, lastPos, lastPosAt, posture }`.
3. Reconcile **every** session in room state, in any phase (round players, lobby players, the
   host, restricted spectators). A session marked connected but with no live socket of its
   current epoch is moved into grace (deadline `now + 30 s`), at the newest of its checkpoint
   or disconnect position. Host succession and the seeker-abort rules then apply through the
   normal grace deadlines. A carrier without a live socket drops their cheese at that position
   (D17). If no session is connected after reconcile, the empty-room expiry is
   set to `now + 10 min` **only if none exists yet**. An existing expiry is kept as it is, so
   repeated wakes or alarms can never push deletion further out. The same rule applies on every
   disconnect: the expiry is set when the room becomes empty and is never extended until
   someone connects, which clears it.
4. Checkpoint rule (one rule everywhere): checkpoints are written every 5 s in active phases,
   so a saved position is normally at most 5 s old. A checkpoint up to 15 s old (up to two
   missed writes) is still used. If the round is active and the newest checkpoint is missing
   or older than 15 s, the round is aborted ("cold abort": no winner, no points, results).
5. Run `advance(now)`, re-arm if needed (D2), then `ensureLoop()` if the phase is active.
6. Send every live socket a `resync` request. Until the answer arrives, the server uses the
   attachment or checkpoint position.

**Seeding before resync.** A rejoining client (page reload, new socket) has no local position.
The rejoin `welcome` carries the server's last accepted position, posture and facing for that
player. The client places its avatar there before it answers `resync`. The reply then passes the
capped-credit movement check (D5) instead of being rejected as a teleport from a spawn point.
Clients that still hold local state (a hibernation wake with the socket still open) answer from
their current position, which is within the credit of the attachment position.

**Durable positions.** Attachments hold the last accepted position. They are updated at most
once per second per player, in memory only, and they cover hibernation wake. For cold restarts
the room stores positions durably in two ways:
- on `webSocketClose`, the leaving player's position (one write per disconnect);
- during active phases, one checkpoint row with all players' positions every 5 s (720
  writes/hour).
A grace-period hider is therefore catchable at a position normally no older than 5 s (at most
15 s, or the round is cold-aborted). DO tests start a room from stored state only (no sockets,
no memory) in each phase (lobby with a host, hiding, seeking with a restricted spectator,
results). They check that every session is reconciled into grace, that host succession and
empty-room expiry are armed, catchability, and cold abort at a 16 s old checkpoint.

**Fencing stale sockets.** Each join or rejoin increments the player's `epoch` in room state and
stores it in the new socket's attachment. The old socket is closed with code 4001 "replaced".
Any message or close event from a socket whose attachment epoch is not the player's current
epoch is ignored. A late close of a replaced socket therefore never starts a grace period, and
a second tab cannot move the player.

**Fresh join vs takeover.** `join` without a token always creates a new player. A new tab has
empty sessionStorage, so it joins fresh, as a restricted spectator if a round is running. `rejoin`
with a token takes over the slot. A client closed with 4001 does not auto-reconnect; it shows
"Open in another tab" with "Play here" (an explicit `rejoin`). This prevents two duplicated tabs
(duplicated tabs copy sessionStorage) from stealing the slot from each other in a loop.

### D5. Client-authoritative movement with server sanity checks
Each client simulates its own avatar locally (instant response, no rubber-banding on mobile
networks) and uploads position, yaw/pitch and posture. The server checks the move against
`maxSpeed * min(now - lastPosAt, 0.5 s) + tolerance` and the bounds. The 0.5 s cap means
standing still does not bank movement for a later teleport. It also checks the seeker freeze
during hiding. Owner decision: this level of protection is enough for the MVP. Walls are not
checked on the server.
- Alternative: server-authoritative inputs with client prediction and reconciliation (needs a
  server physics step and reconciliation code; too much for a friends game MVP).

### D6. Net swing and server-side sweep
Catching is a close-range net swing, not aiming. Values live in shared constants and are tuned
at the playtest: reach 1.8 m, half-angle 45°, wind-up 0.15 s, swing 0.25 s, miss cooldown 1 s,
reach height from feet −0.2 m to +1.0 m. Latency tolerance: +0.3 m reach and +10° angle, so the
effective reach is about 2.1 m and about 110°.

**Server-scheduled resolution, start broadcast first.**
1. The seeker's client sends `swingStart` on press and plays the wind-up at once.
2. The server checks the phase, the role, and that the swing is allowed (see below). It then
   records `startAt = receive time` and broadcasts `swing` (start) via `viewFor()` to everyone
   allowed to see the seeker.
3. It schedules the resolution at `startAt + windUp` with an in-memory timer. A round is active,
   so the object is awake.
4. Clients play a received swing start immediately, outside the 100 ms interpolation buffer, so
   hiders see the wind-up as early as possible.
5. At resolution, the server first calls `advance(now)` (D2) and brings disguise state up to
   date (expiries at `now`, D15). It then rechecks that the same round is still in the seeking
   phase and the sender is still its seeker. If the round ended (timeout, abort) or the phase
   changed, the swing is dropped with no catch and no cooldown. Otherwise it runs `sweep()`
   with the seeker's latest accepted position and facing and the hiders' latest accepted
   positions and current bodies. A hider's move that the server accepts during the wind-up
   counts, so a dodge is possible.
The client never sends a "resolve" message, so a modified client cannot skip the wind-up. With a
0.15 s wind-up and typical latency, the dodge window is tight. The playtest checks it, and the
wind-up may grow to about 0.25 s if dodging never succeeds (tuning, not a design change).

**Swing allowed** only if: the phase is seeking; the sender is the seeker; no swing is pending;
and it is at least 1 s after a missed swing's resolution, or at least the end of the swing
animation (`resolve + 0.25 s`) after a hit. That is the post-hit recovery, enforced on the
server. Early starts are ignored and do not reset timers.

**Sweep.** `sweep(seeker, yaw, hiders, map)` lives in the shared module. For each hider in play
(connected or in grace), it tests five body sample points (head, center, left, right, feet) of
the hider's capsule. A hider is caught if any sample point is inside the sector (reach, angle
and height band, with tolerance) **and** the segment from the net origin to that same point is
not blocked by map boxes.
- The **net origin** is on the seeker's capsule axis at chest height, with no forward offset.
  The capsule can never overlap a wall, so the origin is always on the seeker's side of any wall,
  however thin. A test puts the seeker flush against a 5 cm wall with a hider behind it.
- This handles partial cover: a hider half behind a chair leg is caught through the uncovered
  half, and a point visible only outside the sector does not count.
- All hiders that match are caught by one swing.
- No history rewind. The tolerance covers about 100 ms of latency at walking speed.
- Alternative: the earlier crosshair ray at 4 m, which the owner rejected (catching should be
  physical and close up). Client-resolved swings were also rejected, because they would let a
  modified client skip the wind-up and break the dodge promise.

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

Canonical message names (specs, design and tasks use exactly these):
- client → server: `join`, `rejoin`, `setProfile`, `start`, `nextRound`, `toLobby`, `move`,
  `swingStart`, `disguise`, `undisguise`, `prank`, `takeStart`, `takeCancel`, `takeCommit`,
  `dropCheese`; with the room economy also `buy` and `useItem`;
- server → client: `welcome`, `roomState`, `phase`, `snapshot`, `resync`, `swing`, `caught`,
  `objectEvent`, `cheeseEvent`, `correction`, `results`, `error`, `notice` (message code plus
  params, e.g. a player left) and `poof` (disguise change effect, sent only to recipients who see
  that hider); with the room economy also `itemEvent` and `reveal`. `swingStart` carries the
  seeker's current facing. Swing animations and the
catch position or effect inside `caught` also go through `viewFor()`. Restricted spectators get
only the caught player's name and the remaining count.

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
token hashes, epochs and the host ticket hash. It is written only when the persisted part
changes, never for a movement message. Positions are stored separately, as one checkpoint row
(every 5 s in active phases) plus per-player disconnect positions (D4). After an eviction or
deploy, all sockets are gone: the room reconciles players into grace (D4), clients rejoin with
their tokens, `advance()` applies anything that went overdue, and the resync request restores
live positions.

### D10. Room creation, host ticket and lookup
- `POST /api/rooms`: rate-limited per IP with the Workers Rate Limiting binding. It generates a
  code from 24 letters (no I or O; 331,776 codes) and calls the room's `create()` RPC, which
  refuses if the room has state. The Worker retries up to 5 times. `create()` stores a hash of a
  random one-use host ticket with a 2-minute deadline and returns `{ code, hostTicket }`. The
  client keeps the ticket in sessionStorage for that code and sends it in `join`. The first
  `join` with a matching ticket becomes host, and the ticket hash is deleted in the same write.
  While the ticket is unused and unexpired, capacity for others is 9, so the creator always
  fits.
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
- Tests: Vitest for `src/shared` and client logic; `@cloudflare/vitest-plugin` (formerly
  `@cloudflare/vitest-pool-workers`) for the
  Worker and room DO, with an injectable clock and a fast-rounds config. DO tests drive
  `alarm()` and simulate eviction directly.
- Client modules, no framework:
  - `net/`: socket, reconnect, clock offset, resync reply.
  - `game/`: scene from map data, avatars, interpolation, local controller, role cameras,
    net swing animation.
  - `input/`: keyboard/mouse with Pointer Lock, and touch as a DOM overlay with Pointer Events
    and `touch-action: none`. It resets all input on `pointercancel`, `blur`,
    `visibilitychange` and `pagehide`. Both produce one `InputState` per frame.
  - `ui/`: DOM screens.
  - `i18n/`: typed `ru`/`en` dictionaries.
- Phone rendering: no shadows, `devicePixelRatio` capped at 2, instanced furniture boxes. The
  reference device for the 30 fps target is a mid-range Android phone of the Snapdragon
  720G / Galaxy A52 class. An iPhone 11 is the iOS check. Performance is measured early, with
  10 simulated avatars, before gameplay work builds on the renderer. A headless bot client
  (`scripts/bots.ts`, Node WebSocket clients that walk, crouch and swing on scripted paths)
  provides real network load for the phone tests and the end-to-end playtest.
- Layout: `src/shared/` (protocol, constants, map, physics, los, rules, roomCode, view),
  `src/worker/` (`index.ts` routing, `room.ts`), `src/client/`, `test/`,
  `.github/workflows/ci.yml`, and `.github/workflows/deploy.yml`.
- `wrangler.jsonc`: name `hide-n-seek`, `workers_dev: false`, `preview_urls: false`, the
  custom-domain route and `vars.GAME_HOST` from D14, DO binding `ROOMS` → class
  `Room` with migration `new_sqlite_classes: ["Room"]`, a rate-limit binding and an assets
  binding. Deploys are manual only (`workflow_dispatch`) and only from `main`. The deploy job runs
  in the GitHub environment `production`, which needs owner approval; it is skipped unless the
  repository variable `DEPLOY_ENABLED` is `true`, and a guard job fails unless `production`
  exists with the repository owner as its sole required reviewer. The owner creates the variable, the environment and its
  secrets.

### D13. Free-plan budget
The Workers Free plan limits are separate counters. All of them must hold:

| Limit (per day) | Use per full hour (10 players, active round) | Full-room hours/day |
|---|---|---|
| 100k Worker + DO requests | 10 × 10 uploads/s × 3600 = 360k WS messages ÷ 20 = **18k** requests | ~5.5 |
| 13,000 GB-s DO duration | 128 MB × 3600 s = **450 GB-s** (the snapshot loop keeps the object awake) | ~28 |
| 100k SQLite rows written (each `put` and each `setAlarm`/`deleteAlarm` counts) | nominal (10 players: 30 s + 210 s rounds, 15 rounds/h): checkpoints 720 + disguises 9 × 4 uses × 2 writes × 15 ≈ 1,080 + cheese deliveries ≤ 3/round ≈ 45 + economy (~14 purchase/refund/coin writes per round) ≈ 210 = **≈ 2,050**; stress (below) **≈ 2,700** | ~30 (stress) |
| 5M SQLite rows read | state loaded on wake only | not a limit |

**Write stress case.** The worst case is hiders cycling pickups and drops as fast as the game
allows. If each pickup or drop wrote state, 3 pieces cycled once per second would be about
21,600 writes per hour, and the free plan would last under 5 hours. So cheese pickups, drops
and returns are volatile and ride in the 5 s checkpoint (D17); only deliveries (at most 3 per
round) write. Disguise worst case with spare charges and cheese refills: 9 hiders × about
6 uses × 2 writes × 15 rounds/h ≈ 1,620. Stress total: 720 + 1,620 + 45 + 210 + misc ≈ 2,700
per hour. Shorter rounds with fewer players mean more rounds per hour but fewer hiders, so they
stay below this. A write-count DO test (task 4.3) drives this stress script and asserts at most 4,000
writes per simulated hour.

Without the D2 re-arm guard, writes would be ~396k/hour (Free exhausted in ~15 minutes), so the
guard and its write-count test are required. Uploads happen only on change, so real request
use is lower than this worst case. Lobby and results time
is almost free (hibernation). Requests are the binding limit: about 5 hours of a full room per
day. Static assets do not count (D11). Owner decision: stay on Free. If a session hits the limit,
new requests fail until the daily reset (00:00 UTC), and the fix would be the Paid plan.

### D14. Hostname is one config value
The game is named Nooks, and its hostname is `nooks.zifter.dev`. The hostname is still kept as a
single value so a rename later is a one-line change.
- `game.config.json` at the repo root holds `{ "host": "nooks.zifter.dev" }`. This is the
  only place the hostname is written.
- `npm run config` (`scripts/render-wrangler.mjs`) renders the `routes` custom-domain entry and
  `vars.GAME_HOST` into `wrangler.jsonc`. CI runs it in check mode and fails if `wrangler.jsonc`
  is out of sync. Wrangler has no variable interpolation in config, so rendering is the
  simplest way to keep one source.
- The Worker builds its allowed Origin from `env.GAME_HOST`. In development only (`env.DEV`
  set in `.dev.vars`, never in `wrangler.jsonc`), it also allows `env.DEV_ORIGINS`: a
  comma-separated list for localhost, LAN addresses (`http://192.168.x.y:5173`) and the current
  test tunnel URL. Vite's `server.allowedHosts` needs hostnames, not URLs, so `vite.config.ts`
  converts the list with `new URL(origin).hostname` (for example `192.168.1.20`,
  `abc.trycloudflare.com`). The Worker compares full origins. The client never
  hard-codes the host: room links use `location.origin`.
- **Cellular test URL.** A phone on mobile data cannot reach a LAN address. For the cellular part
  of the phone test, `npm run tunnel` starts a Cloudflare quick tunnel
  (`cloudflared tunnel --url http://localhost:5173`). It gives a temporary
  `https://*.trycloudflare.com` URL with WebSocket support. The script prints the URL and adds
  it to `DEV_ORIGINS` for that session. It needs no account and no deploy, and it is never used
  for production.
- Renaming later means editing `game.config.json`, rendering, and deploying. Cloudflare adds
  the new custom domain. The old one is removed in the dashboard or kept as a redirect in a
  later change.

### D15. Hider disguise
Pure rules live in the shared module (`disguise.ts`), and the room server is authoritative.
- **State per hider** (in room state, persisted only when it changes, a few writes per round):
  `charges`, `cap` (1, or 2 with a confirmed spare charge), `nextChargeAt`, and
  `disguise: { prop, since } | null`. Charges are settled lazily: while `charges < cap` and
  `now >= nextChargeAt`, add one charge and, if still below the cap, set
  `nextChargeAt += 60 s`. Using a charge sets `nextChargeAt = now + 60 s`. A cheese delivery adds one charge up to the cap and does not touch a running timer
  (D17). No alarm and no write is needed for a charge to "arrive".
- **Overlaps while moving:** client collision treats other disguised boxes and real props as
  obstacles for a disguised hider. The server rejects (with a correction) a disguised move whose
  box would overlap one, which is the same check as at activation.
- **Auto-return after 45 s** is applied lazily by `settleDisguises(now)`. It runs on every loop
  tick, at the start of every hider input, before every swing resolution (D6), and on start or
  wake, so the body the net tests is always current. It never uses the storage alarm, which
  keeps the D2 write budget unchanged. Disguise state lives in room state (not in the
  checkpoint) and is written on each activation and return (2 writes per use, see D13). After a
  restart, the stored `{ prop, since }` is restored, and `settleDisguises(now)` returns the hider
  if 45 s have passed.
- **One change at a time:** each hider has a 0.3 s `changingUntil` (the poof). A `disguise` or
  `undisguise` request during it, or a `disguise` while already disguised, is rejected without
  spending a charge. Requests from one socket are handled in order by the single-threaded DO,
  so a double tap cannot spend two charges.
- **Props** come from the map data (D7). Each prop kind has a fixed box (gray-box sizes:
  mug 0.10 × 0.10 × 0.12 m, slipper 0.28 × 0.11 × 0.08, cactus in a pot 0.14 × 0.14 × 0.30,
  book 0.22 × 0.16 × 0.05, jar 0.12 × 0.12 × 0.18). Every box fits inside the standing mouse
  capsule, so transforming never overlaps geometry.
- **Clearance:** disguised movement uses the *crouched mouse capsule* for collision (client and
  server bounds/speed rules alike), while the prop box is used only for rendering and the net.
  A prop can therefore never slide under something a crouched mouse cannot fit under, and
  returning is always possible: as a standing mouse if there is room, otherwise crouched. A
  hider cannot stay disguised forever under low furniture, because the 45 s limit always
  returns them.
- **No overlaps:** a transform is rejected (no charge spent) if the prop box would overlap a
  real prop instance or another disguised hider's box. Two identical mugs inside each other
  would give both away.
- **Transform request** `disguise {}`: the server picks the nearest map prop instance within
  3 m of the hider's accepted position (the client only previews it), checks the role, phase
  and charge, and then spends the charge. `undisguise {}` is always allowed while disguised.
- **Movement:** while disguised, the D5 speed check uses 40% of walking speed, and jump and
  crouch postures are rejected.
- **Net:** `sweep()` uses the prop box's sample points (center, top, two opposite corners,
  bottom) instead of the mouse capsule. Line of sight works the same way.
- **Views:** `viewFor()` sends the seeker `prop` with no name, and sends hiders and ghosts
  `prop` plus `name` and an outline flag. Charge state goes only to its owner.
- **The flaw** must work without color vision. The primary clues are a wobble (a 150 ms tilt
  at random 3-7 s intervals, seeded by the player id so all clients agree) and a small mouse
  tail tip peeking out from under the object. A hue offset of +8-12° is only an extra hint.
  These are client-side rendering rules from shared constants. They are tuned at the playtest so the
  seeker can spot a disguise in about 10 s of attention but not at a glance.
- Alternative: free choice from a menu of props. Rejected, because copying a nearby object
  forces disguises that fit the room and needs no picker UI on phones.

### D16. Ghost pranks (scripted, no physics engine)
- **Map data** marks interactive objects with a kind: `prop` (the five disguise props),
  `door`, or `lamp`. Disguise-source props stand at least 0.5 m from other decor (so a disguise
  next to them never overlaps decor) and at least 6 m from the seeker spawn (so the seeker's
  first look does not land on a cluster of disguises). They are decorative, with no collision and no line-of-sight blocking. This
  means a prank never changes gameplay geometry, and the server needs no physics.
- **Request** `prank {}`: the server collects the interactive objects within 2 m of the ghost
  that are not mid-animation, and picks one **at random**. A ghost can therefore hint at an
  area, but cannot point at an exact object, such as the real mug right next to a disguised
  friend. It checks that the sender is a ghost, the phase is hiding or seeking, the ghost's
  10 s cooldown has passed, and the **room-wide** prank cooldown (3 s) has passed. With 8
  ghosts this caps pranks at one per 3 s for the whole room. A request rejected by the room
  cooldown does not start the ghost's own cooldown. It then
  broadcasts `objectEvent { id, anim, startAt }` to everyone who can see the map, including
  restricted spectators, because it reveals no player.
- **Animations** are short scripted tracks played from `startAt` with the server clock offset,
  so all clients agree:
  - prop: a wobble (±12° three times, 0.8 s) or, on alternate pranks, a fall onto its side
    (0.4 s with a small bounce);
  - door: swings 60° open and back (1.5 s);
  - lamp: a flicker pattern (2 s).
  Fallen props stand back up after 20 s.
- **Object state** (fallen until when, animation end) lives in memory with the round. It is
  sent in `welcome`/`roomState` to joiners and reconnects, and reset at round start. It is not
  persisted: after a cold restart objects reset, which is harmless. So pranks cause no storage
  writes, and their requests are rare (one per ghost per 10 s at most).
- Ghost cooldown and object locks are checked in the shared `prank.ts`, with unit tests.
- Sound for pranks comes later with audio (v2).
- Alternative: a physics engine (Rapier, cannon-es). Rejected: heavy on phones, needs
  server-side simulation or trust in clients, and scripted motion is enough to catch the
  seeker's eye.

### D17. Cheese heist
- **Durable vs volatile state.** Piece states (`home | carried | dropped | delivered`, carrier,
  drop position, `version`) are volatile. They live in memory and in the 5 s position checkpoint
  row, which is written anyway (D4). Only a **delivery** writes room state immediately (count
  and pending points). Pickup and drop cycling therefore costs no extra writes, however often
  it happens (see D13 stress case). After a cold restart, pieces come from the checkpoint, and
  carriers without a live socket drop at their checkpoint position (D4 reconcile).
- **Placement:** at the hiding→seeking transition, `advance()` picks 3 of the 8 map spots with a
  seeded RNG stored in the round, so it is replayable and identical for all clients.
- **Takes are bound and expiring.** `takeStart {pieceId}` creates an in-memory ticket
  `{ roundId, playerId, epoch, pieceId, pieceVersion, startPos, expiresAt: now + 1.5 s }`, if
  the hider is in play, not disguised, not carrying, within 0.7 m with line of sight from the
  hider's chest to the piece, and the piece is free. Every accepted `move` of that hider during
  the hold must stay within 0.2 m of `startPos`, or the ticket is dropped (continuous
  stillness). `takeCommit` succeeds only if the ticket still matches the current round, epoch
  and piece version, at least 0.95 s passed, and line of sight still holds. `takeCancel`, a
  rejoin, a restart (tickets are memory-only) or any piece version change drop tickets. The
  single-threaded DO decides ties: the first valid commit wins and bumps the piece version,
  which voids the other tickets.
- **Carrying:** the speed limit is 75%, jump is rejected (D5 check), and `disguise` is rejected.
  The carried piece is part of the carrier's snapshot entry. Crumbs are not sent as data: each
  client that receives the carrier spawns a crumb every 0.4 s along the interpolated path and
  fades it after 8 s. Restricted spectators never receive carriers, so they see no trails.
- **Drop and return:** `dropCheese`, a catch (inside swing resolution, D6), a disconnect, and
  cold-restart reconcile all set `dropped` at the last accepted or checkpoint position, bump
  the version and set `returnAt = now + 20 s`. Returns are applied by the loop tick (active
  phases only) and by `advance()` on wake, and are keyed by piece version. A pickup bumps the
  version, so a stale return can never move a carried piece. Returns need no alarm.
- **Delivery:** checked on each accepted move of a carrier that ends inside a mouse hole's
  0.5 m zone. Room state keeps `deliveries: [{ pieceId, courierId, at }]`, and the pending
  points are written **in the same state write**. A delivery whose `pieceId` is already listed
  is ignored. On a cold restart, pieces listed there are marked delivered even if the (older)
  checkpoint shows them carried, so a delivery can never be restored or counted twice.
- **Drop-to-deny guard:** each hider's `lastDropAt` is kept in memory and in the checkpoint. A
  catch less than 1 s after that hider dropped a piece still gives the seeker the +1 recovery
  point. The third
  delivery ends the round through `advance()`'s end-condition check, in timestamp order with
  other deadlines.
- **Points are staged.** All round points (survival, catches, cheese) are pending in round
  state and are credited to score (and wallet) once, when the round ends:
  - with a winner (seeker win, hider timeout win, cheese victory), everyone is credited;
  - when the seeker leaves (grace expired), hiders still in play are credited what they earned
    so far, without the survival bonus, and the seeker gets nothing;
  - on a cold abort, nothing is credited.
  A forfeiting hider's pending points are dropped. A cheese victory credits each hider in play
  the full 6 survival points plus the bonus, once, replacing their elapsed-time points rather
  than adding to them.
- **Views:** home pieces and the delivery count go to everyone. Carriers, dropped pieces and
  drop positions go only to recipients who may see hiders (`viewFor()`), never to restricted
  spectators.

### D18. Room economy and items (in the MVP, separable)
This is a separate capability (`room-economy`) with its own task group (tasks group 9), and it
ships in the first playable version (owner decision). It is switched by one room flag
(`economy`), which is on in the MVP. The other capabilities only expose hooks that are inert
when the flag is off:
- the disguise charge cap (default 1);
- prank targets (traps join the candidate set only when they exist);
- `viewFor()` item events;
- the results screen sections.
Turning the flag off removes the economy without touching anything else; DO tests run with the
flag on and off (task 9.4).

- **State:** per player `score`, `wallet` (≤ 15) and `reservations` (items reserved for the next
  round, already paid). Purchases and wallet changes are written on change (a few per round).
- **Order at round end:** stage → credit (D17) → participation coins (+2 to every player who
  took part as seeker or hider, ghosts included; none on a cold abort) → fix leaders if the
  rotation just completed → open the shop. All of this happens in the same `advance()` step
  that enters the results phase, so participation coins are always spendable in that shop.
  Participation coins replace the earlier "losing side" bonus. The simulation showed the
  losing side is usually the hiders at 4 players and the seeker at 10, so a side-based bonus
  would always feed the same role.
- **Buying:** `buy {item}` is validated by the pure `shop.ts`:
  - the expected next-round role (results phase) or the actual seeker role (own hiding phase);
  - the price with the surcharge, `ceil(price × 1.5)`, for the fixed leaders. Leaders are
    recomputed only when all current players have the same number of seeker turns (a
    completed rotation): every player at the top score then. They stay until the next
    completed rotation, and nobody is a leader before the first one. This stops a mid-rotation
    lead, which is mostly "who has already been the seeker", from being taxed;
  - the per-item limit, the seeker's 10-coin round cap, and the wallet.
  Coins are taken at once.
- **Confirm or refund:** at round start, after rotation decides the actual roles, reservations
  that match a player's actual role are confirmed. Everything else is refunded to the wallet,
  capped at 15. This covers a skipped seeker, someone who sits out in grace, and a host who
  returns to the lobby. Unused items are cleared at round end without refund.
- **Use window:** `useItem` is accepted only in the seeking phase of the round the item belongs
  to. Delayed effects (popper pop, trap hold end) run `advance(now)` first and recheck the round
  id and phase. If the round ended or left seeking, the effect is dropped.
- **Mousetrap:** placed 0.6 m in front of the seeker's accepted position, on the floor below.
  It is rejected (item kept) within 2 m of a mouse hole zone. The trigger is a **swept** test:
  the segment from a hider's previous accepted position to the new one, inflated by the body
  radius, against the 0.25 m trap disc. A fast move between two updates cannot tunnel through.
  On trigger: `heldUntil = now + 4 s`, D5 rejects position changes until then (corrections),
  a disguise ends, and the seeker gets a marker via `viewFor()`. Ghost pranks may pick an armed
  trap as a random target and disarm it, but each ghost can disarm at most one trap per round.
  After that, traps leave that ghost's candidate set.
- **Popper:** a straight throw along the seeker's facing to the first box hit or 10 m, landing
  on the floor below. The 0.6 s flight is broadcast to everyone. The pop comes 1 s after landing
  (an in-memory timer; the round is active) and is subject to the use-window recheck. It then
  runs `settleDisguises(now)` and sends `reveal { ids, until }` to the seeker only. The reveal
  is a render hint; a modified seeker client could wallhack anyway (accepted, D5).
- **Spare charge:** a confirmed spare charge sets that hider's cap and starting charges to 2
  for the round (D15 charge rules).
- **Later items** (cheese bait, cat whistle, springs, quiet paws, cheese sniff) are described in
  the game design document and will get their own change.
- **Persistence:** score and wallet die with the room. Persistent cosmetics with accounts are a
  later idea.

### D19. Seeking length and normalized survival points
A simulation of 5,000 full rotations per variant (see the game design document, «Баланс и
теория игр») showed the seeker winning 85% of rounds at 4 players but only 29% at 10, with a
fixed 180 s search. The seeking length therefore scales with the number of players in the round
at its start: 100 s for 2-3, 110 s for 4, then linear to 210 s for 10 (4: 110, 5: 125, 6: 145,
7: 160, 8: 175, 9: 195, 10: 210, rounded to 5 s). These are playtest-tuned constants in
`constants.ts`.

So that points mean the same at any length, a hider earns 1 survival point per full sixth of
the seeking phase (maximum 6), plus the 2-point survival bonus. A cheese victory always
credits the full 6 + 2. The length is fixed at round start: players who join or leave later
do not change it.

## Risks / Trade-offs

- [Free-plan request cap hit during a long session] → movement sent only on change, 10 Hz cap,
  and the budget is checked in Workers analytics after the first playtest.
- [Client-authoritative movement allows wall hacks and small speed hacks] → speed (with capped
  credit) and bounds checks on the server. Accepted for a friends game.
- [Net catches feel unfair under latency or partial cover] → +0.3 m / +10° tolerance, five
  body sample points, swing animation for feedback. Values live in shared constants and are
  tuned at the playtest.
- [Seeker spams the net while running through rooms] → 1 s miss cooldown, wind-up, close range.
  Revisit after the playtest.
- [Storage writes exhaust the Free plan] → the alarm re-arm guard (D2), the write-count test,
  and positions only in 5 s checkpoints.
- [Alarm and wake bugs (double transitions, lost deadlines, two loops)] → all time logic is in
  pure `advance()` with unit tests for duplicate, late and overdue deadlines. DO tests cover
  eviction and wake.
- [Mobile browsers differ on fullscreen, orientation lock and touch cancellation (iOS Safari
  has no orientation lock)] → best effort with a rotate hint, input reset on every interruption
  event, and tests on one iOS and one Android device.
- [10 avatars too heavy for mid-range phones] → measured early with simulated avatars (tasks
  group 4) before features pile on.
- [DO restart mid-round (deploy) disconnects everyone] → state persisted on every change,
  positions checkpointed, players reconciled into grace, cold abort if the checkpoint is
  missing; clients rejoin, then resync. Deploys are avoided during play.
- [Disguise too strong or too weak] → the tint, the blink interval, 45 s duration, 40% speed
  and 60 s recharge are all shared constants and are covered by the playtest list.
- [Ghost pranks mislead or annoy too much, or signal exact spots] → random target within 2 m,
  10 s per-ghost and 3 s room-wide cooldowns, object locks, no player targeting. Ghosts can
  still roughly hint at an area; that is accepted as part of the social fun. Review at the
  playtest.
- [Economy snowballs to the leader] → score and wallet are separate, the leader (fixed only
  after equal seeker turns) pays +50%, everyone who took part gets participation coins, the wallet is capped at 15, items last one round, and
  the seeker spends at most 10 per round. Watch at the playtest.
- [Cheese victory too easy or impossible] → 3 pieces, 8 spots, 8 m hole distance, 75% carry
  speed and an 8 s crumb trail are constants tuned at the playtest.
- [Provisional scoring feels off] → values in shared constants; revisit after playtests.

## Migration Plan

Greenfield, no data migration. Rollout:
1. Merge with CI green. The deploy job waits for owner approval in the `production`
   environment.
2. Owner adds Cloudflare secrets for the deploy job and approves the first deploy. Cloudflare
   creates the `nooks.zifter.dev` DNS record from the custom domain route.
3. Smoke test: create a room on desktop, join from a phone, play one round.
Rollback: `wrangler rollback` to the previous version, or remove the custom domain route to take
the game offline. No other site is affected.

## Open Questions

None that block implementation. One owner decision is still open in the proposal: the Cloudflare
secrets setup for the deploy job.
