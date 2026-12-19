# Design: Solo play and server-side bots

## Context

The room Durable Object is authoritative (`add-playable-mvp`). Clients upload their own movement,
and the room checks every move with a capped speed credit. It schedules net swings, tracks
disguise charges, cheese take tickets and pranks, and builds every outgoing message with
`viewFor()`. A 10 Hz loop runs only in active phases. Bots fit this model as players without a
socket that act from inside the loop.

The map is being redesigned in `redesign-house-level`. That change owns the layout and the level
data format. This change consumes its navigation graph, hiding-spot tags and zones, and does not
add per-map knowledge of its own.

## Goals / Non-Goals

Goals:
- One human can play a full round as seeker or as mouse against bots, on desktop and phone.
- Bots use only information a human in the same role could have, or a documented simplification.
- Bots act through the same validated code paths as humans: no bot-only shortcuts in rules.
- Three difficulty levels that feel different and are tuned by constants.
- No change to free-plan cost per round compared with the same number of humans.

Non-goals: see the proposal's Out of Scope.

## Decisions

### D1. Bots are players without a socket
A bot is a `PlayerRec` with `bot: { difficulty, nameKey }` and `connected` treated as "present
while any human is connected" (D8). It has an id, color, score and seeker turns like a human. Bots
never hold a token or ticket and can never be host. Profiles: the server picks a free color and a
name key from a fixed list (`bot.name.1`..`bot.name.12`, localized on the client, for example
"Pugovka" / «Пуговка»). Duplicates get the usual suffix.

Alternative considered: bots as headless WebSocket clients (like `scripts/bots.ts`) running in a
second Worker or Durable Object. Rejected: it doubles DO requests and duration, needs a fake
origin and token path, and still needs the same perception code. In-room bots cost one function
call per tick.

### D2. Bots act through the human handlers
Each tick, `RoomEngine.tick(now)` first runs `advance(now)` and disguise settling, then calls
`bots.step(now)`. A bot brain returns intents, which the engine turns into the same calls a
message from that player would trigger:
- movement: the bot integrates its body with the shared `stepWalker` (two 50 ms substeps per tick)
  and submits the result through `move()`, which runs the capped-credit sanity check, bounds, the
  seeker freeze, take stillness, delivery detection and disguise overlap exactly as for humans;
- `swingStart(yaw)`, `disguise`, `undisguise`, `takeStart`/`takeCommit`/`takeCancel`,
  `dropCheese`, `prank`.

A bot that would be rejected is rejected (for example a swing during the miss cooldown), and its
brain sees the same error a client would. This keeps one rules implementation and lets every
existing rule test cover bots. Engine tests also replay a bot's intents as client messages and
compare the resulting state (equivalence test).

### D3. Perception: what a bot may know
Each tick, a bot builds its percept from `viewFor(state, botId)` (the same data a human client of
that role receives) and then filters it further by what a human would actually see on screen:

| Role | Raw data from `viewFor` | Extra filter for bots |
|---|---|---|
| Seeker (hiding) | nothing about hiders | none needed: frozen and blind |
| Seeker (seeking) | hider positions (to render them) | a hider counts as seen only inside the view cone (horizontal FOV of the seeker camera), within the difficulty's view range, with line of sight from the eye to at least one of the five body sample points (shared `los.ts`), for the difficulty's reaction time. Crouched hiders count at 0.7 x range, hiders inside a `dark` or `under` hiding spot at 0.5 x range. |
| Seeker | disguised hider appears as a prop | it is treated as a prop. Each visible wobble within 6 m has the difficulty's notice chance. A prop of a kind that is not in the map's prop list at that place gets a second chance (map knowledge a regular human player has). |
| Seeker | crumbs, carrier with cheese, cheese states, prank events | same view cone, range and line-of-sight filter; the HUD counters (mice left, cheese delivered) are known as they are to a human |
| Mouse | seeker position, other mice | the seeker counts as seen with line of sight within 15 m in any direction (simplification: a human mouse can look around freely in the third-person camera). Other mice are always known (friends talk to each other). |
| Ghost | everything | ghosts can neither catch nor block, so no filter |

Documented simplifications: the mouse's all-round awareness above; bots coordinate hiding-spot
choice through a shared room "blackboard" (humans on a call do the same); bots know the map
(navigation graph, hiding spots, real prop places), as a player who has played a few rounds does.
Bots never read another player's disguise state, charges, take tickets or exact positions outside
their percept. Unit tests build percepts from crafted states and check that hidden hiders, hiders
behind walls and hiders outside the cone do not appear.

### D4. Navigation from the level data
The bot planner reads these parts of the level data (format owned by `redesign-house-level`; names
here are placeholders until that format is final, task 1.1):
- **navigation graph**: nodes (position, zone) and edges with a move type (walk, crouch, jump,
  drop, climb) and who may use them (mouse, seeker, both); a carrier may not use jump edges;
- **hiding spots**: position, zone, tags (`under`, `behind`, `inside`, `high`, `dark`,
  `prop-cluster` with the prop kinds nearby), an exposure score 0-1 and a capacity;
- **zones**: names and adjacency, used for search order;
- cheese spots, mouse holes and spawns (already in the map).

Paths come from A* on the graph (a few hundred nodes; cached per goal for 2 s). Between nodes, the
bot steers with the shared physics; a bot stuck for 1.5 s (no progress) replans from its nearest
node, and after 3 failures marks the edge as blocked for 10 s. The graph is validated by a test
that walks every edge with the shared physics for the bodies allowed on it, so a bot can never
need a move a human could not make.

### D5. Role behaviour
Behaviour trees are small hand-written state machines with weighted choices from a seeded RNG
(seed = room code + round + bot id), so tests are deterministic.

**Seeker bot.** Hiding phase: frozen. Seeking: picks the next target spot by
`priority = exposureWeight(spot) x unchecked(spot) / (1 + pathCost)` with the difficulty's memory
of checked spots. "Checking" a spot means getting line of sight to it within 2.5 m, or swinging
into it for `under` and `inside` spots. Clues override the plan: a seen hider (chase), crumbs
(follow the trail toward the newest crumb), a missing cheese piece (go to the nearest mouse hole
and guard it for a while), a prank event within earshot range (hard: ignores pranks 70% of the
time, easy: always looks). Chase: move to keep the hider inside reach, swing when the predicted
target lies inside the sweep reach and angle, with the difficulty's aim error added to the yaw.
After a miss it obeys the 1 s cooldown like anyone.

**Mouse bot.** Hiding phase: claims a free hiding spot on the blackboard, preferring good spots
(hard) or near ones (easy), walks there, crouches if the spot is `under` or `inside`, and disguises
if the spot is a `prop-cluster` and it has a charge (the disguise picks the nearest prop as for
humans). Seeking: stays still. Flees when it sees the seeker closer than the flee distance and
approaching, along mouse-only edges to the spot that is farthest by seeker path cost. Cheese: when
the seeker has not been seen for the difficulty's calm time and a piece is reachable, it goes for
it, holds still for the take, and carries it to the hole with the lowest seeker exposure. It
drops the piece and flees if the seeker comes close.

**Ghost bot.** Wanders near the seeker at a distance, and pranks a random object in range at most
once per 20-40 s (the ghost cooldown and room-wide cooldown still apply). It never stays still
next to a hider (it must not hint a hider's place more than a human ghost could).

### D6. Difficulty and constants
All numbers live in `BOTS` in `src/shared/constants.ts` and are playtest-tuned:

| Constant | Easy | Normal | Hard |
|---|---|---|---|
| Reaction time | 0.9 s | 0.5 s | 0.25 s |
| Seeker view range | 8 m | 12 m | 16 m |
| Seeker horizontal FOV | 80 deg | 90 deg | 100 deg |
| Aim error (uniform +-) | 20 deg | 10 deg | 4 deg |
| Checked-spot memory | 20 s | 45 s | 90 s |
| Disguise notice chance per wobble | 10% | 35% | 70% |
| Mouse spot choice | random of nearest 5 | weighted by quality | best free by quality and distance |
| Mouse flee distance | 3 m | 5 m | 7 m |
| Calm time before a cheese run | 40 s | 25 s | 12 s |

Bots earn points and coins like humans and appear in results, but never buy items (no shop AI in
this change). The seeker bot does not use mousetraps or poppers.

### D7. CPU and storage budget (free plan)
- Bot logic runs only inside the existing 10 Hz tick in active phases; nothing runs in the lobby,
  on results, or when no human is connected.
- Budget: all bots together at most 3 ms median and 8 ms at the 99th percentile per tick with 9
  bots on the redesigned level, measured in a workers-pool benchmark test (task 4.4). Line-of-sight
  tests are capped per tick (perception updates are spread over ticks round-robin: each bot
  refreshes its full percept at least every 0.3 s).
- Storage: bot state that matters after a restart (score, wallet, role, disguise, cheese) is in
  room state like a human's; brains, paths and memory are in memory only. Bot positions are in the
  5 s position checkpoint. The write-count tests from `add-playable-mvp` are rerun with 9 bots and
  must show no more writes than 9 humans doing the same actions.

### D8. Bots and connection rules
- Emptiness, room expiry, host succession, grace and "all offline" use humans only. A bot is never
  in grace and never forfeits.
- When no human is connected, bots freeze: they skip `bots.step`, and the snapshot loop stops as
  today when there is nobody to send to. When the last human's grace expires during a round, the
  round ends as an abort (no winner) even if the seeker is a bot. The existing seeker-expiry rule
  covers human seekers. Bots are then removed and the room expires as an empty room.
- Cold restart: bots are restored from room state and the checkpoint; their brains start fresh
  (replan from the current position). Bot positions follow the same checkpoint rules as human
  positions (D4 in `add-playable-mvp`), so a missing or too old checkpoint cold-aborts the round
  exactly as it does today.

### D9. Interim navigation fixture
Until `redesign-house-level` lands, tests use a hand-made navigation graph and a few tagged spots
for the current gray-box house, kept under `test/fixtures/`. It is test-only. The game ships bots
only with the real level data, so the bot feature flag stays off in production until then.

### D10. Seeker choice with bots
`RoomState.seekerMode`: `rotate` (default), `me` (the host always seeks), `notMe` (the host never
seeks). In `rotate`, bots join the rotation only when `botsSeek` is on (host toggle, default off
when at least two humans are present, on in solo "take turns"). In `notMe`, the seeker rotates
among bots (and other humans if any). Late-join and grace rules are unchanged.

### D11. Protocol and capacity
New client messages (host only, lobby or results phase, rate-limited by the existing limiter and
the profile interval): `setBots { count, difficulty }` and `setSeekerMode { mode, botsSeek }`. The
room view adds `bot` and `nameKey` to player info and the room settings. `count` is clamped so
humans plus bots stay within 10. A human joining a room that is full only because of bots
replaces the newest bot at once in the lobby or results. During a round the human joins as a
restricted spectator and the newest bot leaves at the round end (the room may hold 11 entries for
that round; the snapshot cost of one spectator is negligible).

### D12. Solo flow
"Play solo" calls the same `POST /api/rooms` (same rate limit), joins as host with the ticket,
sends `setSeekerMode` and `setBots`, then `start`. The settings are remembered in localStorage. The
solo room is a normal room: its link works, and a friend who opens it joins as described in D11.

## Risks / Trade-offs

- Bots that feel stupid (stuck on furniture, staring at walls) ruin solo play. Mitigation: graph
  edge walk test, stuck detection, a debug overlay in dev builds that draws paths, percepts and
  the current state per bot.
- Bots that feel unfair (seeker that "knows"). Mitigation: perception tests (D3), reaction delay,
  aim error, a fairness checklist in the playtest doc.
- CPU growth with a denser level (more line-of-sight boxes). Mitigation: per-tick caps, a spatial
  grid over map boxes for line of sight (shared, also speeds up the human swing check), benchmark.
- The level data format is not final. Mitigation: task 1.1 aligns names with
  `redesign-house-level` before implementation; the bot code reads level data through one small
  adapter.

## Migration Plan

Feature flag `BOTS_ENABLED` (Worker var, off by default) until the redesigned level and bots pass
the playtest. No storage migration: new fields are optional and default to "no bots".
Rollback: turn off the flag; rooms with bots in progress finish their round.

## Open Questions

- Should hard bots in a mixed room be allowed to seek by default? (Proposed: no; host toggle.)
- Bot names: a fixed list of cute mouse names in both languages, or "Bot 1..9"? (Proposed: names.)
