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
first step (D13). The re-review at b64827c led to: timestamp ordering of deadlines and actions
with grace first only on exact ties, and the round continuing while bot mice remain (D8); colors
and markers for up to 13 records, and joins into non-full rooms without replacing bots (D11);
deduplicated, budgeted wobble windows (D3); physics checks in CI with a stamp verified at start
(D4); recorded inputs separated from expected intents, with timer events logged (D10); and room
integration, flaw seed transport and timing instrumentation moved into the prototype ahead of the
benchmark (D13).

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
- range scaling by the zone's `mood` from the level data (`dark` moods halve the range); every
  body counts at its one height (`remove-crouch` removed the crouched 0.7 size factor);
- a reaction delay: an object must stay visible for the difficulty's reaction time before it
  enters the percept.

**3. It is anonymous.** A percept contains **observations**, not player ids: `{ track, kind, pos,
posture, carrying, lastSeenAt }` where `kind` is `mouse`, `prop`, `seeker`, `crumb` or `cheese`; a
seeker observation also carries its facing (`yaw`), which a human sees on screen.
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
The bot's notice chance is applied per event.

**Wobble windows are deduplicated and budgeted** (within the D5 caps):
- the room computes the wobble windows of every active disguise once per tick into a shared cache
  (`windowsByDisguise`, covering `[now - 100 ms, now + 300 ms]`), not once per bot;
- a bot gets at most one `wobble` event per disguise per window, however many ticks or refreshes
  overlap it; the window id (disguise seed + window start) is remembered until the window ends;
- because a 150 ms window can fall between a bot's 0.3 s percept refreshes, the percept builder
  schedules one extra visibility check at the window's midpoint, but only for prop observations
  already in the bot's percept; these checks use the same per-tick line-of-sight budget, and a check
  dropped for budget means the bot misses that wobble (it never gets one it could not have seen).

The tail tip follows the same rules to the tail tip: it is a static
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

Field names follow the `LevelDef` format of `redesign-house-level` (aligned at its commit
d830e08). Bots read the level compiled for the round's tier: S (2-5 players), M (6-8), and for 9-10
players L (attic round) and LG (garden round), which alternate by round number. Zones whose class
the tier does not open, and moves whose `gate` names such a zone class, do not exist for bots that
round.

Seeking times: one time per house size, 120 s for S (2-5 players), 150 s for M (6-8) and 200 s
for L and LG (9-10), approved by the owner on 2026-12-19 (`redesign-house-level` D4). Bots and their tests take the
seeking time from the shared table for the round's player count and never hard-code it.

| Field | Check |
|---|---|
| `nav.nodes`: list of `{ id, pos, zone }` | every node lies in exactly one zone, on walkable ground for the bodies of its moves (a body of that kind placed at the node does not intersect colliders and stands on a floor within 0.05 m) |
| `nav.moves` (directed): `from`, `to`, `move` (`walk`, `jump`, `drop`; `crouch` was removed by `remove-crouch`), `bodies` (`mouse`, `seeker`), `carrierOk`, optional `gate` (a zone class) | every move is traversed, per tier in which it is open, by a simulated body of each allowed kind using the shared physics and a scripted input for its move type within 3 s; `carrierOk` moves need no jump. There is no climbing: vertical routes are walks on steps, jumps and drops |
| connectivity, per tier (S, M, L, LG) | from every hider spawn, every hide spot and every cheese spot are reachable for a mouse; from every cheese spot a hole is reachable by `carrierOk` moves; the seeker spawn reaches every zone open to the seeker |
| `spots`: id, `kind` (`hide`, `cheese`, `hole`, `hiderSpawn`, `seekerSpawn`), zone, pos, node | every spot lies in exactly one zone and has a node within 0.5 m (for hides, the spot's own node) |
| hide spots: tags, exposure, capacity, `quality` (`obvious`, `clever`, `risky`), `cover` (instance ids) | tags are from the closed list (`under`, `behind`, `inside`, `high`, `dark`, `prop-cluster`); exposure is in [0, 1]; capacity is 1-3; quality is set; every `cover` id names an existing instance; a mouse (full height) fits at the spot |
| `props`: id, zone, kind, pos, yaw | every real prop is in a zone and at least 0.5 m from the next one (already in `game-map`) |
| `zones`: id, tier, `bounds` (a list of disjoint boxes), neighbours, `mood` | neighbours are symmetric; the boxes of a zone do not overlap; every node and spot is in exactly one zone |
| `version`, `hash`, `stamp` | the bot tests pin the hash; the stamp is checked as below |

**Where each check runs.** The physics sweeps (move traversal and the walkable-node check) are too
slow for a Worker start, so they run in CI:
- CI runs the full contract, including all physics sweeps, and writes a **contract stamp**:
  `sha256(level data) + sha256(shared physics and body constants) + contract version`. The stamp is
  generated into the bundled level module, and CI fails if the committed stamp differs from the one
  it computed.
- At Worker start (first room that needs bots), the Worker recomputes the level and physics hashes
  of what it actually bundled, compares them with the stamp, and runs only the cheap structural
  checks (ids, tags, ranges, zone symmetry, reachability on the graph without physics).

If the stamp does not match or a structural check fails, the room disables bots (solo and "add
bots" show "bots are unavailable") and logs the failed check; it never runs bots on unchecked
data.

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
  After 3 failures on one move, that move is blocked for that bot for 10 s.

### D6. Role behaviour and difficulty
Brains are small hand-written state machines, as described in the proposal: the seeker searches by
priority and memory, follows observed clues, chases and swings with aim error; mice claim distinct
spots, disguise where they can, stay still, flee along mouse routes and make cheese runs when calm;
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
| Mouse spot choice | random of the nearest 5, mostly `obvious` | weighted by exposure, any quality | best free by exposure and distance, prefers `clever` and `risky` |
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

### D8. Precedence: grace, deadlines, catches and rewards
Bots are never in grace. Emptiness, room expiry, host succession and the all-offline rules count
humans only. When no human is connected, bots freeze. They are skipped by `bots.step`, they stay
where they are, and the snapshot loop stops as today.

These rules apply only to rounds that include bots; rounds without bots keep the existing
`round-lifecycle` rules unchanged.

**Ordering by timestamp.** Every event has a timestamp: a deadline its `at`, a human message its
server arrival time, and a bot intent the `now` of the tick that produced it. Events are applied in
timestamp order, as the existing `deadlines()` sort in `advance.ts` already does for deadlines.
Ties at exactly the same millisecond use the existing rank: grace expiries (by join order), then
the phase deadline, then the ticket, then room expiry, and player and bot events after the deadlines
of the same millisecond. Grace therefore wins only on an exact tie. `advance(now)` applies every
deadline with `at <= now` in that order, so a late alarm or a delayed tick gives the same result as
one on time. After each applied deadline, the end condition is checked. When the round has ended,
only the remaining events that belong to that round are discarded as stale (its phase deadline,
swing resolutions, takes and bot intents of that round); deadlines that do not depend on the round,
such as other grace expiries, the ticket and room expiry, are still applied in order (as today).

**End of round.** The end condition is the existing `checkEnd()` in `rules.ts`: the round ends when
all 3 cheese pieces are delivered or when no hider is in play. Bot mice are hiders in play, so the
round continues after the last human mouse is caught while bot mice remain. The caught human
becomes a ghost and watches or pranks until the end.

| Situation | Outcome |
|---|---|
| The last connected human's grace expires during a round | The round ends at that expiry as **"no humans left"**: no winner, **nobody scores** (humans or bots), staged cheese points are dropped, the bots are removed, and the room goes to the lobby with no players (expiry timer runs). |
| That expiry and the seeking deadline at the same millisecond | Exact tie: grace ranks first, so "no humans left" applies and the deadline is dropped. |
| Seeking deadline at 100.0 s, the last human's grace expiry at 100.4 s, the next advance runs at 105 s | Timestamp order: the deadline applies first (normal result: hiders in play win), and the later grace expiry finds the round already ended and only removes the player. |
| Grace expiry at 99.6 s, deadline at 100.0 s, advance at 105 s | The grace expiry applies first: "no humans left", the deadline is dropped. |
| A human is in grace but another human is connected | Normal rules: bots keep acting; the disconnected human is catchable at the last position, as today. |
| All humans in grace, the phase deadline passes before any grace expires | The deadline applies normally. Frozen bots score by the normal rules: survival points for bot mice in play; a frozen bot seeker gets points only for catches made before. |
| A bot mouse reaches a hole in the tick at `now`, and the seeking deadline is at or before `now` | The deadline (earlier or tied timestamp) applies first, so the delivery is rejected as after the round, as for a human message arriving after the deadline. |
| A bot seeker catches the last human mouse while bot mice are still in play | The round continues. The human becomes a ghost. The round ends when every bot mouse is caught (seeker win), at the deadline (hiders in play win), or by cheese victory. |
| A human seeker's grace expires, other humans are connected | The existing seeker-expiry abort applies; bots in play keep their points so far like human hiders. |
| A bot is reserved to leave at round end (D11) | It plays and scores normally, then leaves after the results are computed; its score is shown in those results. |

Tests drive `advance()` with delayed calls (one advance covering several deadlines in different
orders, and exact ties) and check that the result does not depend on when the advance runs.

### D9. Seeker choice with bots
`RoomState.seekerMode`: `rotate` (default), `me` (the host always seeks), `notMe` (the host never
seeks). In `rotate`, bots join the rotation after the humans only when `botsSeek` is on (host
toggle, default off; solo "take turns" and solo "mouse" set it on). In `notMe`, the seeker rotates
among the other humans, and among the bots too only when `botsSeek` is on; with nobody else
allowed, the host seeks. A bot never seeks while `botsSeek` is off, in any mode (owner decision:
bots do not seek with friends by default). Late-join and grace rules are unchanged.

### D10. Determinism and replay
- Each bot has an RNG seeded from `(roomCode, roundCounter, botId)`; the percept builder uses no
  randomness. The flaw seed of each disguise comes from the room RNG, which is seeded per round
  and stored in round state.
- Bots read time only through `now` passed into the engine.
- **Recorded inputs** are only what comes from outside the engine: human messages with their
  arrival times, connection opens and closes, and every **timer event** with its firing time
  (`alarm()` calls, snapshot loop ticks, swing resolution timers, wake and cold-restart starts).
  Bot intents are not inputs.
- **Expected intents** are recorded separately as an output trace: for each tick, the intents each
  bot produced and the engine's accept or reject result.
- Replay feeds the recorded inputs, in order, to a fresh engine started from the same stored state.
  It regenerates the bot intents and checks two things after every tick: the state hash matches,
  and the regenerated intents equal the expected trace. A mismatch reports the first diverging
  tick and bot. Each brain-related test is run once and then replayed. CI fails on any divergence.
- Golden runs: one seeded round per role and difficulty on the kitchen prototype level, with the
  final state hash and the intent trace pinned. Intentional behaviour changes update them in the
  same PR.

### D11. Capacity, replacement, reservations and colors
- At most 10 **active** players (humans plus bots) in a round, in every room, solo or not.
- A human who joins a room that is **not full** joins under the normal rules (in the lobby or
  results: at once; during a round: as a restricted spectator who plays from the next round). No
  bot leaves. This is also what happens when a friend opens the link of a solo game with fewer than
  10 players.
- A human who joins a room that is full only because of bots:
  - in the lobby or results: the newest unreserved bot leaves at once and the human takes the place;
  - during a round: the human joins as a restricted spectator and **reserves** the newest
    unreserved bot, which leaves at the round end.
- At most 3 reservations at a time (`BOTS.maxReservations`), so the room holds at most 13 player
  records. A join that would need a fourth reservation is rejected as "room is full".
- A reservation is released when the reserving human's grace expires before the round end. The
  bot then stays.
- While reservations exist, the host cannot add bots. A solo game's bot count is a target: if
  friends joined, "Next round" with settings fills only the free places up to 10.

**Colors.** The palette has 12 colors and a room can hold 13 records, so colors are exclusive only
among humans:
- humans always have distinct palette colors (at most 10 humans, 12 colors). The color list sent to
  a joining human marks only human-held colors as taken;
- a bot takes a palette color that no human and no other bot holds, if there is one; otherwise it
  shares a color with another bot. Bots are always told apart by the bot badge, their name label
  and a **bot marker** on the character (a small antenna on the mouse's ear band, design in
  `rich-house-art`);
- when a human picks a color a bot holds, the bot switches to another free color, or shares one with
  another bot if none is free.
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

### D13. Kitchen pilot first (shared)
Before the full implementation, the kitchen pilot checks the hard parts and gives measured
numbers for the estimate. Its contents, in order:
1. the kitchen of the `redesign-house-level` kitchen pilot (its task group 1), with its
   navigation graph passing the D4 contract and stamp;
2. **minimal room integration**: bots as room players, driven from the real `tick()` through the
   human handlers, with the freeze rule; created through a dev-only room option (the solo UI comes
   later);
3. **per-disguise flaw seed transport**: the seed stored with the disguise, sent in snapshots to
   clients that render the disguise, the client wobble switched to `src/shared/flaw.ts`, and the
   shared window cache of D3;
4. **timing instrumentation** in the engine: per-tick timings of `advance`, disguise settling,
   percepts, planning, brains, intents, snapshot building and sending, collected in memory and
   readable by tests and a dev-only endpoint;
5. a normal seeker bot and three normal mouse bots;
6. the replay harness (D10);
7. only then, the full-loop DO benchmark (D7) using the instrumentation.
The kitchen pilot is task group 1 in all three changes (`redesign-house-level` for the level data,
compiler and validator core; this change for bots; `rich-house-art` for the art), and they share
one gate. The rest of this change is gated on reviewing the pilot and its numbers.

### D14. Groups 2-6: interfaces and decisions made during implementation
**Client interface** (for `redesign-game-ui` G2; `src/shared/protocol.ts`):
- client messages `setBots { count?, difficulty? }` (at least one field), `setSeekerMode { mode:
  rotate | me | notMe, botsSeek? }` and `nextRound { settings?: { bots?, difficulty?, seekerMode?,
  botsSeek? } }`; the solo body of `POST /api/rooms` takes `role: seeker | mouse | turns`;
- `RoomView.bots` (`BotsView`): `available` (flag and validated level), `solo`, `count`, `max` (bots
  the room can hold now: 10 places minus humans, waiting humans and an unused host ticket), `difficulty`,
  `seekerMode`, `botsSeek`, `reservations` (0-3; while above 0, bots cannot be added) and `readyAt`
  (the next accepted bot setting, server clock);
- `PlayerInfo.leaving` (a bot a waiting human reserved; it leaves at the round end) and
  `PlayerInfo.waiting` (that human); the bot leave notice is `left` with `params.bot` = the bot's
  name key, so clients show the localized name;
- error codes `rate_limited` (with `retryAt` when known), `bots_unavailable`, `bots_reserved` and
  `settings_invalid` (a `nextRound` rejected as a whole; `params.reason` names the cause);
- the room lookup's `takenColors` lists human-held colors only (D11).

**Decisions:**
- With `BOTS_ENABLED` on and the level contract passing, every new room (also "Play with friends")
  plays the bot level, so the host can add bots; with the flag off, rooms are unchanged.
- Throttle state (the 2 s interval and the roster changes per minute) lives in the room's memory:
  a restart forgets it, which can only allow one more request.
- Bots that change state in one tick commit together, so with bots a round can take fewer state
  writes than the same actions by humans (each human message commits alone). The cost test checks
  "no more than humans" per storage key and equal checkpoint counts.
- A prank's target is drawn from the round seed, the ghost and the time, not the room RNG, so the
  same prank message gives the same result in a replay or a twin room (D10).
- Seekers act as a human with a mouse would: the bot camera has a pitch (sent in its `move`
  messages) and tilts toward what it checks or chases; a high hiding spot is checked with a jump and
  a swing on the way up; a chase that misses gets closer before the next swing.
- Search style per difficulty, beside the D6 table: the chance to sweep the net at a checked spot
  (easy 45%, normal 80%, hard 100%), how long the seeker lingers there (2.0 / 1.1 / 0.7 s) and the
  search order (obvious spots first, any, clever spots first). Mice reset their calm time and flee
  only when the seeker is close and looking or coming their way (its facing and its own movement),
  never because they themselves walk toward it.
- Review fixes (Astra, at 84e02c3): every round end, the cold abort included, removes reserved
  bots, and a round start drops stale reservations and the newest bots above 10 active players; a
  waiting human's grace expiry releases the reservation only while the round is still running (in a
  delayed batch where the round ended first, the bot leaves at that end); wobble checks use the
  disguise's current snapshot position and only inside the window; with bots off, every bot
  setting is refused, restored bots stay still and leave at the round end; `max` counts waiting
  humans; golden runs pin the exact intent trace as well as the final state.
- Bot intents are canonical at dispatch (positions to 0.1 mm, angles to 0.1 mrad, like a rounded
  client upload), so the recorded trace and its golden pin are the exact messages the room got; a
  change of 0.1 mm or 0.1 mrad in any one intent fails the pin.
- When the driver cannot reach a goal (no path within the expansion cap, or stuck twice on the way),
  it tells the brain, which picks another known goal (D5 fallback).
- Ghost bots float 1.6 m above the floor near objects close to the seeker, keep more than 1 m from
  every mouse and prop they see, and prank when their own cooldown is over.
- The difficulty-ordering brain test needs a level with several rooms: on the one-room kitchen pilot
  every seeker finds every still mouse; it runs on the largest shipped bot level as soon as one with
  three or more zones ships (the ground-floor slice of `redesign-house-level`).

## Risks / Trade-offs

- Bots that feel stupid (stuck, staring at walls). Mitigation: the move-walk contract, stuck
  handling, and a dev-only debug overlay with paths, percepts and states.
- Bots that feel unfair. Mitigation: anonymous screen-filtered perception, import restriction,
  perception tests, reaction delay and aim error.
- Screen-filtered perception may be too expensive with a dense level. Mitigation: per-tick caps,
  the collider grid, and the prototype measurement before the rest of the work.
- The level data format is not final. Mitigation: one adapter, the contract validator, and task
  1.1 aligning names with `redesign-house-level`.

## Migration Plan

Production sets `"bots": true` in `game.config.json`. Running `npm run config` renders
`"BOTS_ENABLED": "1"` in `wrangler.jsonc`. To roll back, set `bots` to false or omit it,
regenerate the config and redeploy. No storage migration is needed. Rooms with a round in progress finish it, and bots are removed at the round
end.

## Decisions by the owner (2026-12-19)

- Bots do not seek by default in rooms with friends; the host turns it on (`botsSeek`).
- Bots have cute mouse names in both languages (for example "Pugovka" / «Пуговка»), not "Bot 1..9".
- The difficulty table of D6 and the tiers and seeking times of `redesign-house-level` are approved
  as planned.
