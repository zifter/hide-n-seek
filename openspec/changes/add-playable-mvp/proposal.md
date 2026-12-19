# Proposal: Add the first playable version (MVP)

## Why

The repository is empty. The goal is a game that a group of friends can open by link on
desktop or phone and play several rounds of hide-and-seek in one evening. The first
playable version proves the whole loop (rooms, real-time sync, server-run rounds, catching,
results) on a gray-box map. Art, sound and extra mechanics come after that.

## What Changes

- New Cloudflare Worker `hide-n-seek` on `game.zifter.dev` that serves the client and
  upgrades WebSocket connections to a per-room Durable Object.
- Room lobby: create a room, get a 4-letter code and a shareable link
  (`game.zifter.dev/ABCD`), join by code or link, pick a name and color, host starts the game.
- Real-time sync: clients send their own movement state, the room broadcasts snapshots at a
  fixed rate, and clients interpolate remote players. Reconnecting keeps the player's slot.
- Server-run rounds: seeker rotation, a hiding phase (seeker blinded and frozen), a seeking
  phase, win conditions, per-round and cumulative scoring, and a results screen.
- Catching: the seeker aims a crosshair and catches a hider with a short-range ray. The server
  checks phase, distance, line of sight and a miss cooldown before it accepts the catch.
- Ghosts: caught players become free-flying spectators that the seeker and hiders
  cannot see.
- Gray-box map: one small two-floor "grandma's house" made of boxes and stairs, defined once as
  shared data and used for client collision and server line-of-sight checks.
- Controls: keyboard and mouse with pointer lock, plus touch controls in the same version
  (virtual joystick, swipe camera, jump, crouch and catch buttons).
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
  color), host role, capacity, late joiners, reconnect, room expiry.
- `realtime-sync`: the WebSocket session protocol, movement state upload, server snapshots,
  interpolation, server sanity checks on movement, and what each role is allowed to see.
- `round-lifecycle`: seeker selection, hiding and seeking phases with server timers, win
  conditions, scoring and the results screen.
- `seeker-tagging`: how the seeker catches a hider and how the server validates the attempt.
- `ghost-spectators`: what caught players can do and who can see them.
- `game-map`: the gray-box map, spawn points, collision and line-of-sight geometry.
- `player-controls`: keyboard/mouse and touch input, cameras per role, movement rules.
- `game-localization`: Russian and English UI text, language detection and switching.
- `game-hosting`: serving the game on `game.zifter.dev`, deep links and the WebSocket endpoint.

### Modified Capabilities

None (no existing specs).

## Impact

- New code: `src/shared` (protocol, constants, map, game math), `src/worker` (Worker entry and
  room Durable Object), `src/client` (three.js game, HUD, lobby, input).
- New dependencies: `three`, `vite`, `typescript`, `wrangler`, `vitest`,
  `@cloudflare/vitest-pool-workers`, `@cloudflare/workers-types`.
- Cloudflare: new Worker with a SQLite-backed Durable Object class and a custom domain
  `game.zifter.dev`; a GitHub Actions secret `CLOUDFLARE_API_TOKEN` for deploys.
- Free-plan budget: 100k requests/day; incoming WebSocket messages count 20:1, which is
  about 5 hours of a full 10-player room per day at the planned rate (see design.md).
- No changes to zifter.dev or feed.zifter.dev.
