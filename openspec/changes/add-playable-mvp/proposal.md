# Proposal: Add the first playable version (MVP)

## Why

The repository is empty. The goal is a game that a group of friends can open by link on
desktop or phone and play several rounds of hide-and-seek in one evening. The first
playable version proves the whole loop (rooms, real-time sync, server-run rounds, catching,
results) on a gray-box map. Art, sound and extra mechanics come after that.

## What Changes

- New Cloudflare Worker `hide-n-seek` on `<name>.zifter.dev` (the game name is not decided;
  the hostname is one config value) that serves the client and
  upgrades WebSocket connections to a per-room Durable Object.
- Room lobby: create a room, get a 4-letter code and a shareable link
  (`<name>.zifter.dev/ABCD`), join by code or link, pick a name and color, host starts the game.
  The creator is reserved as host with a one-use ticket. A round needs at least 2 players; 4 or
  more are recommended.
- Real-time sync: clients send their own movement state, the room broadcasts snapshots at a
  fixed rate, and clients interpolate remote players. A 30-second reconnect grace period
  keeps the player's slot. Each player only receives the state their role may see.
- Server-run rounds: seeker rotation, a hiding phase (seeker blinded and frozen), a seeking
  phase, win conditions, per-round and cumulative scoring (provisional values), and a results
  screen. Deadlines fire from one server alarm. Disconnects, forfeits, seeker loss and
  all-offline rooms have defined outcomes.
- Catching: the seeker catches up close by swinging a net (left mouse button or E on desktop, a
  big net button on touch). The net sweeps about 1.8 m in a 90° arc in front of the seeker, with
  a short wind-up and a cooldown after a miss. The server checks phase, role, the swept volume
  (with partial cover and a small latency tolerance) and line of sight.
- Ghosts: caught players become free-flying spectators that the seeker and hiders
  cannot see. Late joiners get a restricted spectator view until the next round.
- Gray-box map: one small two-floor "grandma's house" made of boxes and stairs, defined once as
  shared data and used for client collision and server line-of-sight checks.
- Controls: keyboard and mouse with pointer lock, plus touch controls in the same version
  (virtual joystick, swipe camera, pause, jump, crouch, net and ghost up/down buttons),
  with a 30 fps target for 10 players on a mid-range phone.
- Bilingual UI (Russian and English) with auto-detection and a manual switch.
- Project scaffolding: TypeScript monorepo layout, tests, CI (typecheck, test, build) and a
  deploy workflow. The first production deploy happens only after the owner approves it.

Out of scope for this change: real models, textures and animations; sound and the "squeak"
mechanic; turning into props; emotes and chat; ghost pings; more than one map; accounts,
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
- `ghost-spectators`: what caught players can do and who can see them.
- `game-map`: the gray-box map, spawn points, collision and line-of-sight geometry.
- `player-controls`: keyboard/mouse and touch input, interruption handling, mobile performance,
  cameras per role, movement rules.
- `game-localization`: Russian and English UI text, language detection and switching.
- `game-hosting`: serving the game on `<name>.zifter.dev` from one hostname config value, deep links, the POST room API, Origin checks and the WebSocket endpoint.

### Modified Capabilities

None (no existing specs).

## Impact

- New code: `src/shared` (protocol, constants, map, game math), `src/worker` (Worker entry and
  room Durable Object), `src/client` (three.js game, HUD, lobby, input).
- New dependencies: `three`, `vite`, `typescript`, `wrangler`, `vitest`,
  `@cloudflare/vitest-pool-workers`, `@cloudflare/workers-types`.
- Cloudflare: new Worker with a SQLite-backed Durable Object class and a custom domain
  `<name>.zifter.dev`; a GitHub Actions secret `CLOUDFLARE_API_TOKEN` for deploys.
- Free plan (owner decision). Per full hour of a 10-player round: about 18k requests (of
  100k/day) and 450 GB-s DO duration (of 13,000 GB-s/day). SQLite rows written (100k/day, alarms
  included) are counted separately. They stay around 1-1.5k/hour because the alarm is re-armed
  only when the earliest deadline changes and positions are checkpointed every 5 s. Requests are the binding
  limit: about 5 hours of a full room per day (see design.md D13).
- No changes to zifter.dev or feed.zifter.dev.

## Decisions taken

- Stay on the Workers Free plan.
- Minimum 2 players per round (for testing); 4 or more recommended for normal play.
- Scoring values are provisional and will be tuned after playtests.
- Hiders can see each other.
- Client-authoritative movement with server speed and bounds checks is acceptable.

## Open Questions (owner)

- Game name and subdomain (`<name>.zifter.dev`), set in one config value before the first deploy.

- License for the public repository.
- Cloudflare secrets setup for the deploy job: a dedicated API token for this Worker (Workers
  Scripts, Durable Objects and custom domain edit on zifter.dev), or reuse of the newsfeed
  token, plus the account id.
