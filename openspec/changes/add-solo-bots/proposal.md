# Proposal: Solo play and server-side bots

## Why

After the first playtest the owner wants to play Nooks alone: to test the game without
gathering friends, and for fun. A room with two or three friends also feels empty. Both needs are
met by bot players that run inside the room server and follow the same rules as humans.

## What Changes

- **Bot players** live in the room Durable Object. They have no socket. Each snapshot tick they
  read what a human in their role could see, decide, and act through the same server code paths as
  human messages: movement with the same physics and sanity checks, net swings with the same
  wind-up, cooldown and sweep, disguise charges, cheese take tickets, ghost pranks.
- **Fair perception**: a bot's percept is anonymous (observations, never player ids) and filtered
  to what a human in that role would have on screen (camera view, line of sight, size, light,
  reaction time). The disguise wobble follows one shared 150 ms schedule for clients and bots, and
  bots react only to observable clues. Every simplification is listed in design D3.
- **Navigation from validated level data.** Bots walk on the navigation graph and pick tagged
  hiding spots from the level data format owned by `redesign-house-level`. They only run on level
  data that passes an executable bot level contract (moves traversed with the shared physics,
  reachability, carrier routes, spot tags). Bots get no hand-written per-map scripts, and their
  searches and memories have fixed caps.
- **Seeker bot**: waits blind and frozen during hiding like a human, then searches hiding spots by
  priority and memory. It sees a hider only inside its view cone, range and line of sight, after a
  reaction delay. It reacts to crumb trails, carried cheese and ghost pranks, and may notice a
  disguised hider by its flaw. It swings with an aim error.
- **Mouse bots**: pick distinct hiding spots during hiding, disguise where they can, flee along mouse
  routes when they see the seeker coming, and run cheese to a mouse hole when it looks safe. Caught
  bots become ghost bots that wander and sometimes prank near the seeker.
- **Difficulty** (easy / normal / hard) is one setting per room. It sets reaction time, view range,
  aim error, memory, disguise detection, hiding-spot quality and cheese boldness.
- **Solo play**: a "Play solo" button on the start screen opens a small panel: role (seeker, mouse,
  or take turns), number of bots (1-9, default 5) and difficulty. It creates a normal room, fills it
  with bots and starts the first round at once. The settings travel with the room creation, and
  the room applies them in one step when the creator joins. Bot settings are throttled. The results
  screen offers "Next round" and "Change settings" (one request).
- **Filling a room**: in the lobby and on the results screen the host can add or remove bots and
  set their difficulty. Bots count toward the 10-player limit. A human who joins a room that is
  full only because of bots takes a bot's place, with at most 3 mid-round reservations.
- **Seeker choice with bots**: a room setting "who seeks": take turns (default; with bots in the
  rotation only if the host allows it), always me (solo seeker), or never me (solo mouse).
- **Bots never keep a room alive**: with no human connected, bots freeze. Room expiry, grace periods
  and aborts work on humans only, with an explicit precedence of grace, deadlines and rewards.
- **Deterministic and measured**: seeded bots, input-log replay tests with per-tick state hashes,
  and a full-loop cost test on a real room Durable Object.
- **Kitchen pilot first**: the kitchen pilot is task group 1 in this change, `redesign-house-level`
  and `rich-house-art`; it measures cost and feel, and the rest of the work and the estimate are
  gated on it.
- **Tiers**: bots play on the level compiled for the round's tier (S 2-5, M 6-8, and for 9-10
  players L and LG alternating), using only the zones and moves open in it. Seeking times come from
  the shared table: 120 s for S (2-5 players), 150 s for M (6-8) and 200 s for L/LG (9-10); the
  owner approved them on 2026-12-19.
- UI: bot badge and localized bot names, solo panel and lobby bot controls (RU/EN).

## Capabilities

### New Capabilities
- `bot-players`: server-side bot players, fair perception, role behaviour, difficulty, navigation
  from level data, CPU and storage limits.
- `solo-play`: the solo flow from the start screen to repeated rounds.

### Modified Capabilities
- `game-rooms`: room capacity counts bots; host bot controls; humans replace bots.
- `round-lifecycle`: seeker choice with bots and role preference; bots and offline humans.

## Impact

- `src/shared`: bot difficulty constants, the bot perception helpers (view cone and line of sight on
  the shared map), protocol messages `setBots` and `setSeekerMode`, room state fields for bots.
- `src/worker`: a `bots/` module (brains, planner, navigation) driven from `RoomEngine.tick()`;
  engine changes so bot actions enter through the same handlers as human messages.
- `src/client`: solo panel, lobby bot controls, bot badge, localized bot names.
- Depends on the level data format of `redesign-house-level` (navigation graph, hiding-spot tags,
  zones). Until that change lands, bot tests run on a small navigation fixture for the current
  gray-box house (design D9).
- Free plan: bots add CPU work to the existing 10 Hz room tick (budget in design D7) and no extra
  storage writes beyond what the same number of human players causes.

## Out of Scope

- Bots buying shop items or using the seeker's mousetrap and popper (bots earn coins but do not
  spend them; design D6).
- Pausing a solo round. The round keeps running while the page is hidden, as in multiplayer.
- Offline play without the server, single-player campaigns or tutorials.
- Machine-learned bots, per-player difficulty, or bots that chat.
- Public matchmaking or listing solo rooms.
- Map layout, hiding-spot placement and the navigation graph itself (owned by
  `redesign-house-level`). Art for bots is the same character art as for humans (`rich-house-art`).
