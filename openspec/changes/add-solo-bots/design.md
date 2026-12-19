# Design: Solo play and server-side bots

## Context

The room Durable Object is authoritative (`add-playable-mvp`). Clients upload their own movement,
and the room checks every move with a capped speed credit. It schedules net swings, tracks
disguise charges, cheese take tickets and pranks, and builds every outgoing message with
`viewFor()`. A 10 Hz loop runs only in active phases. Bots fit this model as players without a
socket that act from inside the loop.

The map is being redesigned in `redesign-house-level`, which owns the layout and the level data
format. This change does not add per-map knowledge. It states the level data it needs as an
executable contract (D4) that the level data must pass before bots are allowed to run on it.

Review history: the first version of this design was reviewed by Codex Astra at 21718c5. This
version addresses that review: anonymous, screen-filtered perception with shared flaw events
(D3), bounded searches (D5), atomic and throttled solo setup (D12), bounded reservations (D11),
explicit precedence of grace, deadlines and rewards (D8), executable level contracts (D4),
deterministic replay (D10) and full-loop cost tests (D7). It also adds a kitchen prototype as the
first step (D13).

## Goals / Non-Goals

Goals:
- One human can play a full round as seeker or as mouse against bots, on desktop and phone.
- A bot knows no more than a human in the same role could see on screen. Each exception is listed
  in D3 and covered by a test.
- Bots act through the same validated code paths as humans: no bot-only shortcuts in rules.
- Three difficulty levels that feel different and are tuned by constants.
- Every bot behaviour can be reproduced exactly from a seed and an input log.
- No change to free-plan cost per round compared with the same number of humans.

Non-goals: see the proposal's Out of Scope.

## Decisions

### D1. Bots are players without a socket
A bot is a `PlayerRec` with `bot: { difficulty, nameKey }`. It has an id, color, score and seeker
turns like a human. Bots never hold a token or ticket, are never host, are never in grace and never
forfeit. The server picks a free color and a name key from a fixed list (`bot.name.1`..`bot.name.12`,
localized on the client, for example "Pugovka" / «Пуговка»). Duplicates get the usual suffix.

Alternative considered: bots as headless WebSocket clients (like `scripts/bots.ts`) in a second
Worker or Durable Object. Rejected: it doubles DO requests and duration, needs a fake origin and
token path, and still needs the same perception code.

### D2. Bots act through the human handlers
Each tick, `RoomEngine.tick(now)` runs `advance(now)` and disguise settling, then
`bots.step(now)`. A bot brain returns intents. The engine turns them into the same calls a message
from that player would trigger:
- movement: the bot integrates its body with the shared `stepWalker` (two 50 ms substeps per tick)
  and submits the result through `move()`, which runs the capped-credit check, bounds, the seeker
  freeze, take stillness, delivery detection and disguise overlap exactly as for humans;
- `swingStart(yaw)`, `disguise`, `undisguise`, `takeStart`/`takeCommit`/`takeCancel`,
  `dropCheese`, `prank`.

A rejected intent is rejected exactly as a human message would be, and the brain receives the same
error code a client would. Bot intents are serialized into the same `ClientMsg` shapes, so the
input log of D10 can be replayed through `handle()`.

### D3. Perception: anonymous and screen-filtered
Bot perception is a separate layer, `src/worker/bots/perceive.ts`, with three rules.

**1. The source is the role's own view.** The percept builder starts from the data a human client
of that role would receive: `viewPlayers()`, `viewCheese()`, object events and HUD counters for
the bot's id. It never reads `RoomState.round.hiders`, disguise states, charges, take tickets or
`Volatile` positions of players that `viewFor()` does not include for that role.

**2. It is screen-filtered.** From the role's view, the builder keeps only what would be on a human
player's screen:
- a virtual camera matching the client camera for that role: the seeker's first-person camera
  (field of view, near plane, eye height from the client camera constants); for a mouse, the
  third-person camera behind the mouse at the client's default distance, plus the free-look
  simplification below;
- an object is visible when a line of sight from the camera to at least one of its sample points
  (five for bodies, four corners and center for props) is free in the shared map, and its
  projected height at the reference resolution (1280x720) is at least 6 px;
- range scaling by the zone's lighting mood from the level data (`dark` zones halve the range) and
  by posture (crouched bodies count at 0.7 of their height);
- a reaction delay: an object must stay visible for the difficulty's reaction time before it
  enters the percept.

**3. It is anonymous.** A percept contains **observations**, not player ids: `{ track, kind, pos,
posture, carrying, lastSeenAt }` where `kind` is `mouse`, `prop`, `seeker`, `crumb` or `cheese`.
`track` is a local number that the percept builder assigns by nearest-neighbour matching between
frames (max 1 m jump). The builder drops a track after 0.5 s out of view, so a mouse that leaves view
and comes back gets a new track. Brains import only percept types. A lint rule (an import
restriction test) fails if a file under `bots/brains/` imports `state.ts`, `volatile.ts` or
`view.ts`.

A disguised hider is observed as `kind: "prop"` with its prop kind and pose, exactly like the
real props in view. There is nothing in the observation that tells them apart.

**Flaw and clue events are shared with the client.** The disguise wobble schedule moves from the
client (`wobbleTilt` in `avatar.ts`) to `src/shared/flaw.ts`. A deterministic function
`wobbleWindows(seed, fromMs, toMs)` returns 150 ms windows at 3-7 s intervals. The client animates
the wobble inside those windows, and the percept builder emits a `wobble` event for a prop
observation only if the prop is visible (rule 2) during such a window. The seed is a per-disguise
random value stored with the disguise and sent to clients that render it, not the player id.
The bot's notice chance is applied per event. The same applies to the tail tip: it is a static
part of the disguised model and counts as a flaw only within 3 m and in view, with a lower
per-second notice chance.

Other clues are limited to what is observable:
- crumbs and a carrier holding cheese: only when visible under rule 2;
- a cheese piece missing: only when the bot sees a cheese spot empty that it saw occupied earlier
  (it remembers the cheese spots it has seen), or when the HUD counter for delivered cheese
  changes;
- ghost pranks: only when the pranked door, lamp or prop is visible at the time of the event (the
  game has no sound);
- the HUD counters a human sees (mice left, cheese delivered, timer).

**Documented simplifications** (each with a test):
- *Mouse free look*: a human mouse can turn the camera freely, so a mouse bot's camera is treated as
  rotating: the seeker is visible to it with line of sight within 15 m in any direction, if
  rule 2's size and lighting checks pass.
- *Team chat*: mouse bots share hiding-spot claims through a room blackboard, as friends on a call
  would. The blackboard holds only claims ("spot X taken"), not positions of seen seekers.
- *Map knowledge*: bots know the level data (navigation graph, hiding spots, the original place and
  kind of every real prop), as a player who has played a few rounds does. A seeker bot may treat
  a prop observation that does not match any original prop within 0.3 m as suspicious, with a
  notice chance per second in view.

### D4. Executable level contract
Bots read level data only through `LevelAdapter`, and only after the data passes
`validateBotLevel(level)` (shared module, pure, run in CI and at Worker start). The contract:

| Field (placeholder name, aligned in task 1.1) | Check |
|---|---|
| `nav.nodes`: id, pos, zone | every node is inside bounds, on walkable ground for the bodies of its edges (a body of that kind placed at the node does not intersect colliders and stands on a floor within 0.05 m) |
| `nav.edges`: from, to, move (`walk`, `crouch`, `jump`, `drop`, `climb`), bodies (`mouse`, `seeker`), carrier-ok | every edge is traversed by a simulated body of each allowed kind using the shared physics and a scripted input for its move type within 3 s; `carrier-ok` edges need no jump |
| connectivity | from every hider spawn, every hiding spot and every cheese spot are reachable for a mouse; from every cheese spot a mouse hole is reachable by carrier-ok edges; the seeker spawn reaches every zone the seeker can enter |
| `spots`: id, pos, zone, tags, exposure, capacity, node | tags are from the closed list (`under`, `behind`, `inside`, `high`, `dark`, `prop-cluster`); exposure is in [0, 1]; capacity is 1-3; the spot's node is within 0.5 m; a crouched mouse fits at the spot |
| `props` original places | every real prop is in a zone and at least 0.5 m from the next one (already in `game-map`) |
| `zones`: id, bounds, neighbours, lighting mood | neighbours are symmetric; every node and spot is in exactly one zone |
| `version`, `hash` | the bot tests pin the hash; a change of level data re-runs the bot suites |

If validation fails at Worker start, the room disables bots (solo and "add bots" show "bots are
unavailable") and logs the failed check; it never runs bots on unchecked data.

### D5. Navigation and bounded searches
- A* on the navigation graph with a node-expansion cap of 2,000 per request. A request that hits
  the cap returns "no path", and the brain falls back to the nearest reachable spot that is already
  known.
- At most 3 path requests per tick for all bots together, queued round-robin. Results are cached
  per (start node, goal, body, carrier) for 2 s.
- Line of sight: at most 150 segment tests per tick for all bots together, against a uniform grid
  over map colliders. Each bot refreshes its full percept at least every 0.3 s, and the reaction
  delay is counted from the refresh that first saw the object.
- Spot choice considers at most the 16 best candidates after a cheap pre-score (distance by
  straight line and zone order).
- Bot memory is bounded: at most 64 remembered spots, 32 tracks and 16 crumbs per bot, oldest
  first out.
- Stuck handling: no progress toward the next node for 1.5 s, then replan from the nearest node.
  After 3 failures on one edge, that edge is blocked for that bot for 10 s.

### D6. Role behaviour and difficulty
Brains are small hand-written state machines, as described in the proposal: the seeker searches by
priority and memory, follows observed clues, chases and swings with aim error; mice claim distinct
spots, crouch or disguise, stay still, flee along mouse routes and make cheese runs when calm;
ghosts wander near the seeker and prank within the cooldowns, never lingering next to a hider.
All random choices use the seeded RNG of D10.

All numbers live in `BOTS` in `src/shared/constants.ts` and are playtest-tuned:

| Constant | Easy | Normal | Hard |
|---|---|---|---|
| Reaction time | 0.9 s | 0.5 s | 0.25 s |
| Seeker view range (lit zone) | 8 m | 12 m | 16 m |
| Aim error (uniform +-) | 20 deg | 10 deg | 4 deg |
| Checked-spot memory | 20 s | 45 s | 90 s |
| Notice chance per visible wobble | 10% | 35% | 70% |
| Notice chance per second for a misplaced prop | 2% | 6% | 12% |
| Mouse spot choice | random of nearest 5 | weighted by exposure | best free by exposure and distance |
| Mouse flee distance | 3 m | 5 m | 7 m |
| Calm time before a cheese run | 40 s | 25 s | 12 s |

The field of view is not a difficulty setting: it is the client camera's, so bots see what a human
on the default settings sees.

Bots earn points and coins like humans and appear in results, but never buy items. The seeker bot
does not use mousetraps or poppers.

### D7. Cost budget, measured on the full loop
- Bot logic runs only inside the existing 10 Hz tick in active phases with a human connected.
- **Full-loop test** in the workers pool: a real `Room` Durable Object with one WebSocket client
  and 9 bots runs a full round (hiding and seeking) on the kitchen prototype level and later on the
  full level. It measures the whole tick: `advance`, disguise settling, bots, snapshot building and
  sending. Budget: whole tick at most 5 ms median and 12 ms p99. The bot part is at most 3 ms median.
  The test also reports the DO wall time per round, so the daily free-plan duration use can be
  projected (recorded in the PR).
- The same test counts storage writes. With 1 human and 9 bots, writes must not exceed those of the
  same scripted actions by 10 humans (the `add-playable-mvp` write-count tests).
- The budgets are re-checked when the level changes (the level hash is pinned in the test).

### D8. Precedence: grace, deadlines and rewards
Bots are never in grace. Emptiness, room expiry, host succession and the all-offline rules count
humans only. When no human is connected, bots freeze. They are skipped by `bots.step`, they stay
where they are, and the snapshot loop stops as today.

These rules apply only to rounds that include bots; rounds without bots keep the existing
`round-lifecycle` rules unchanged.

`advance(now)` keeps its order: time, then grace expiries by join order, then the phase deadline,
then room expiry. Player events are applied in the order the server receives them; a bot's
intents in a tick count as received at that tick's `now`, after `advance(now)`. The following
table makes the combinations explicit:

| Situation | Outcome |
|---|---|
| The last connected human's grace expires during a round | The round ends at that expiry as **"no humans left"**: no winner, **nobody scores** (humans or bots), staged cheese points are dropped, the bots are removed, and the room goes to the lobby with no players (expiry timer runs). |
| That expiry and the phase deadline fall on the same `advance` | Grace expiries come first, so "no humans left" wins and the deadline is not applied. |
| A human is in grace but another human is connected | Normal rules: bots keep acting; the disconnected human is catchable at the last position, as today. |
| All humans in grace, the phase deadline passes before any grace expires | The deadline applies normally (hiders win at the seeking deadline). Frozen bots score by the normal rules: survival points for bot mice in play, and nothing extra for a frozen bot seeker. |
| A bot mouse delivers cheese in the same tick as the seeking deadline | The deadline is applied by `advance(now)` before bot intents, so the delivery is rejected as after the round. This is the same rule as a human message arriving after the deadline. |
| The seeker is a bot and the last human mouse is caught | Seeker win, normal scoring for everyone including bots. |
| A human seeker's grace expires, other humans are connected | The existing seeker-expiry abort applies; bots in play keep their points so far like human hiders. |
| A bot is marked to leave at round end (D11) | It plays and scores normally, then leaves after the results are computed; its score is shown in those results. |

### D9. Seeker choice with bots
`RoomState.seekerMode`: `rotate` (default), `me` (the host always seeks), `notMe` (the host never
seeks). In `rotate`, bots join the rotation after the humans only when `botsSeek` is on (host
toggle, default off; solo "take turns" sets it on). In `notMe`, the seeker rotates among the other
players. Late-join and grace rules are unchanged.

### D10. Determinism and replay
- Each bot has an RNG seeded from `(roomCode, roundCounter, botId)`; the percept builder uses no
  randomness. The flaw seed of each disguise comes from the room RNG, which is seeded per round
  and stored in round state.
- Bots read time only through `now` passed into `tick()`.
- The test harness runs the engine with a fake clock and records every input (human messages with
  their arrival times, ticks) into an **input log**. Replaying the log from the same stored state
  gives an identical state hash after every tick. Each brain-related test is run once and then
  replayed. The CI test fails on any divergence.
- Golden runs: one seeded round per role and difficulty on the kitchen prototype level, with the
  final state hash pinned. Intentional behaviour changes update the hash in the same PR.

### D11. Capacity and bounded reservations
- At most 10 **active** players (humans plus bots) in a round.
- A human who joins a room that is full only because of bots:
  - in the lobby or results: the newest unreserved bot leaves at once and the human takes the place;
  - during a round: the human joins as a restricted spectator and **reserves** the newest
    unreserved bot, which leaves at the round end.
- At most 3 reservations at a time (`BOTS.maxReservations`), so the room holds at most 13 records.
  A join that would need a fourth reservation is rejected as "room is full".
- A reservation is released when the reserving human's grace expires before the round end. The
  bot then stays.
- While reservations exist, the host cannot add bots.

### D12. Solo setup: atomic and throttled
- `POST /api/rooms` accepts an optional `solo: { role, bots, difficulty }` body. The same per-IP
  creation rate limit applies. The Durable Object stores the solo settings in the room at
  creation, in the same write as the room.
- When the creator joins with the host ticket, the room applies the settings **in one turn**: it
  adds the bots, sets the seeker mode and starts the round, with a single state write. If the
  creator never joins, the room expires as an unused room (2 min) without ever creating bots.
- Between rounds, the solo panel sends one `nextRound { settings? }` message. The settings change
  and the round start are applied together, or the whole message is rejected.
- Throttles: host bot messages (`setBots`, `setSeekerMode`, `nextRound` with settings) share the
  profile change interval (one per 2 s). The bot roster can change at most 10 times per minute per
  room. Requests over these limits are rejected with `rate_limited`, and the room state does not
  change.

### D13. Kitchen prototype first
Before the full implementation, a kitchen prototype checks the hard parts and gives measured
numbers for the estimate: the kitchen zone of the level data (or the current gray-box kitchen if
the new level is not ready), its navigation graph passing the D4 contract, one seeker bot and
three mouse bots (normal), the full-loop cost test, and a replay test. The art side of the same
prototype is in `rich-house-art` (task group 1). The rest of this change is gated on reviewing
the prototype and its numbers.

## Risks / Trade-offs

- Bots that feel stupid (stuck, staring at walls). Mitigation: the edge-walk contract, stuck
  handling, and a dev-only debug overlay with paths, percepts and states.
- Bots that feel unfair. Mitigation: anonymous screen-filtered perception, import restriction,
  perception tests, reaction delay and aim error.
- Screen-filtered perception may be too expensive with a dense level. Mitigation: per-tick caps,
  the collider grid, and the prototype measurement before the rest of the work.
- The level data format is not final. Mitigation: one adapter, the contract validator, and task
  1.1 aligning names with `redesign-house-level`.

## Migration Plan

Feature flag `BOTS_ENABLED` (Worker var, off by default) until the redesigned level and bots pass
the playtest. No storage migration: new fields are optional and default to "no bots". Rollback:
turn off the flag. Rooms with a round in progress finish it, and bots are removed at the round
end.

## Open Questions

- Should bots be allowed to seek by default in mixed rooms? (Proposed: no; the host turns it on.)
- Bot names: cute mouse names in both languages, or "Bot 1..9"? (Proposed: names.)
