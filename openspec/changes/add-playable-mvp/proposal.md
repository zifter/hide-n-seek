# Proposal: Add the first playable version (MVP)

## Why

The repository is empty. The goal is a game that a group of friends can open by link on
desktop or phone and play several rounds of hide-and-seek in one evening. The first
playable version proves the whole loop (rooms, real-time sync, server-run rounds, catching,
results) on a gray-box map. Art, sound and extra mechanics come after that.

## What Changes

- New Cloudflare Worker `hide-n-seek` on `nooks.zifter.dev` (game name: Nooks / «Норки»;
  the hostname is one config value) that serves the client and
  upgrades WebSocket connections to a per-room Durable Object.
- Room lobby: create a room, get a 4-letter code and a shareable link
  (`nooks.zifter.dev/ABCD`), join by code or link, pick a name and color, host starts the game.
  The creator is reserved as host with a one-use ticket. A round needs at least 2 players; 4 or
  more are recommended.
- Real-time sync: clients send their own movement state, the room broadcasts snapshots at a
  fixed rate, and clients interpolate remote players. A 30-second reconnect grace period
  keeps the player's slot. Each player only receives the state their role may see.
- Server-run rounds: seeker rotation, a 30-second hiding phase (seeker blinded and frozen), a
  seeking phase that scales with player count (110 s at 4 players to 210 s at 10, playtest-tuned), win conditions, per-round and cumulative scoring (provisional values), and a results
  screen. Deadlines fire from one server alarm. Disconnects, forfeits, seeker loss and
  all-offline rooms have defined outcomes.
- Catching: the seeker catches up close by swinging a net (left mouse button or E on desktop, a
  big net button on touch). The net sweeps about 1.8 m in a 90° arc in front of the seeker, with
  a short wind-up and a cooldown after a miss. The server checks phase, role, the swept volume
  (with partial cover and a small latency tolerance) and line of sight.
- Disguise: a hider can turn into a nearby small object (mug, slipper, cactus, book, jar).
  They start each round with one charge, and a new charge comes 60 s after one is used. A
  disguised hider moves slowly, cannot jump, returns at will or after 45 s, and looks slightly
  wrong (a wobble and a peeking tail tip, plus a slight tint). The net still catches them. Charges are tracked on the server.
- Ghosts: caught players become free-flying spectators that the seeker and hiders cannot see.
  They can prank map objects to distract the seeker: knock over a light prop, swing a door,
  flicker a lamp. The server picks a random object within 2 m. Pranks have a 10 s cooldown per
  ghost and 3 s room-wide, are scripted and server-synced, and have no sound
  in the MVP. Ghosts still cannot catch, block or point at players. Late joiners get a
  restricted spectator view until the next round.
- Cheese heist: 3 cheese pieces appear at the start of seeking. A hider can carry one to a mouse
  hole, slowed, unable to jump or disguise, showing the cheese and a crumb trail. A caught
  carrier drops it. Each delivery gives points and a refilled disguise charge. Delivering all 3
  is an instant hider "cheese victory".
- Room economy: points also fill a coin wallet (capped at 15) that is spent in a shop on the
  results screen and during the seeker's hiding phase. The first version sells a mousetrap and
  a popper to the seeker and a spare disguise charge to hiders. Anti-snowball rules apply: the
  leader (fixed after equal seeker turns) pays +50%, everyone who took part gets +2
  participation coins, and there are per-round limits.
  Everything lives per room and evening, with no accounts.
- Gray-box map: one small two-floor "grandma's house" made of boxes and stairs, defined once as
  shared data and used for client collision and server line-of-sight checks.
- Controls: keyboard and mouse with pointer lock, plus touch controls in the same version
  (virtual joystick, swipe camera, pause, jump, crouch, net and ghost up/down buttons),
  with a 30 fps target for 10 players on a mid-range phone.
- Bilingual UI (Russian and English) with auto-detection and a manual switch.
- Project scaffolding: TypeScript monorepo layout, tests, CI (typecheck, test, build) and a
  deploy workflow. The first production deploy happens only after the owner approves it.

Out of scope for this change: real models, textures and animations; sound and the "squeak"
mechanic (and sounds for pranks and disguises); a physics engine; the later shop items (cheese bait, cat whistle, springs, quiet paws, cheese
sniff); accounts and persistent cosmetics; emotes and chat; ghost
pings or markers; more than one map; accounts,
persistence across sessions, matchmaking or public room lists; strict anti-cheat; Workers Paid
plan features.

## Capabilities

### New Capabilities

- `game-rooms`: creating rooms by code, joining by code or link, player identity (name,
  color), host ticket and succession, capacity, late joiners, reconnect grace, room expiry.
- `realtime-sync`: the WebSocket session protocol, movement state upload, server snapshots,
  interpolation, resync after wake, stale-connection fencing, server movement checks, and what
  each role is allowed to see.
- `round-lifecycle`: seeker selection, hiding and seeking phases with server timers, win
  conditions, deadlines, disconnects and forfeits, scoring and the results screen.
- `seeker-tagging`: the net swing, its swept volume, cover rules, cooldown and server validation.
- `hider-disguise`: disguise charges, allowed objects, disguised movement and duration, the
  visible flaw, who sees what, and catching disguised hiders.
- `cheese-heist`: cheese placement, pickup, carrying, dropping, delivery, rewards and cheese
  victory.
- `room-economy`: score and wallet, shop windows, items and limits, leader surcharge, participation
  coins, mousetrap, popper and spare charge.
- `ghost-spectators`: what caught players can do (including object pranks and their limits) and
  who can see them.
- `game-map`: the gray-box map, spawn points, disguise props, interactive objects, collision and
  line-of-sight geometry.
- `player-controls`: keyboard/mouse and touch input, interruption handling, mobile performance,
  cameras per role, movement rules.
- `game-localization`: Russian and English UI text, language detection and switching.
- `game-hosting`: serving the game on `nooks.zifter.dev` from one hostname config value, deep links, the POST room API, Origin checks and the WebSocket endpoint.

### Modified Capabilities

None (no existing specs).

## Impact

- New code: `src/shared` (protocol, constants, map, game math), `src/worker` (Worker entry and
  room Durable Object), `src/client` (three.js game, HUD, lobby, input).
- New dependencies: `three`, `vite`, `typescript`, `wrangler`, `vitest`,
  `@cloudflare/vitest-pool-workers`, `@cloudflare/workers-types`.
- Cloudflare: new Worker with a SQLite-backed Durable Object class and a custom domain
  `nooks.zifter.dev`; a GitHub Actions secret `CLOUDFLARE_API_TOKEN` for deploys.
- Free plan (owner decision). Per full hour of a 10-player round: about 18k requests (of
  100k/day) and 450 GB-s DO duration (of 13,000 GB-s/day). SQLite rows written (100k/day, alarms
  included) are counted separately. They stay around 1-1.5k/hour because the alarm is re-armed
  only when the earliest deadline changes and positions are checkpointed every 5 s. Requests are the binding
  limit: about 5 hours of a full room per day (see design.md D13).
- No changes to zifter.dev or feed.zifter.dev.

## Decisions taken

- Game name Nooks (Russian «Норки»), hostname `nooks.zifter.dev`.
- License: MIT (added in this PR).

- Hiding phase 30 s. Seeking scales with player count, from 100-110 s (2-4 players) to 210 s
  (10), with survival points normalized to 6 for a full survival (design D19).
- Disguise and ghost pranks are part of the first playable version (owner decision).
- Cheese heist is in the first playable version. The owner has **not yet decided** whether the
  basic economy (wallet, shop, mousetrap, popper, spare charge) ships now or in v1.1. It is a
  separable capability (`room-economy`) with its own task group (tasks group 9). To defer it,
  move `specs/room-economy` and group 9 into a new change; other capabilities only have hooks
  that default to off.

- Stay on the Workers Free plan.
- Minimum 2 players per round (for testing); 4 or more recommended for normal play.
- Scoring values are provisional and will be tuned after playtests.
- Hiders can see each other.
- Client-authoritative movement with server speed and bounds checks is acceptable.

## Open Questions (owner)

- MVP scope for the economy: ship `room-economy` (tasks group 9) now, or move it to v1.1.


- Cloudflare secrets setup for the deploy job: a dedicated API token for this Worker (Workers
  Scripts, Durable Objects and custom domain edit on zifter.dev), or reuse of the newsfeed
  token, plus the account id.
