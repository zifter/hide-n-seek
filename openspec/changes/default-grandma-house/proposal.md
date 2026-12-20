# Proposal: Rooms play grandma's house by default

## Why

On 2026-12-20 the owner opened a room with friends on nooks.zifter.dev (main at 69673e2) and got
the old look: the gray-box MVP map (green ground, plain box walls, a few cubes), not the new house.
The redesigned house, its art and the new characters were only reachable through the dev
`?level=` parameter. Three things kept them out of production:

1. The Worker gave a new room a level only when `BOTS_ENABLED` was on (add-solo-bots D14). That
   flag is off in production, so every room had no level and both the server and the client
   played the MVP map (`mapFor()` fell back to it).
2. Solo needs `BOTS_ENABLED` too, and without a level override it played the kitchen pilot.
3. `grandma-house` was marked gray-box (`dressed: false`): the client drew its collision boxes and
   never loaded the art, so the new characters (#13), which come with the dressed level, never
   appeared either. The dresser also skipped furniture that has no art yet, which would have left
   invisible colliders in rooms the art does not cover.

The owner wants the new house by default, with the tier by player count as approved (S for 2-5
players, M for 6-8, L and LG alternating for 9-10), dressed with the art, in the lobby preview and
in rounds, and no gray-box fallback in production.

## What Changes

- **Default level**: every new room plays `grandma-house` (`DEFAULT_LEVEL`), with friends or solo,
  whatever `BOTS_ENABLED` says. A shipped level named in the creation body (the dev `?level=`
  parameter) still wins. The tier is picked per round from the players, as before
  (`redesign-house-level` 5.1).
- **No gray-box fallback in production**: the client maps a room view without a level (a room
  stored before this change) to the default house, and starts on it before the first room view. A
  stored room without a level moves to the default house when the Room loads it between rounds; a
  round in progress finishes on its own map. The MVP map stays only as the engine's map for tests
  that create rooms without a level.
- **Dressed house**: `grandma-house` is marked dressed. The dresser draws furniture the art pack
  does not cover yet as its collision boxes in a painted-wood placeholder color, so nothing that
  blocks a player is invisible. The new characters come with the dressed level (no URL parameter;
  `?characters=legacy` still shows the old ones in dev).
- **Bots**: the bot level is the default house. The level contract check runs for the room's own
  level and is cached per level. Solo stays behind `BOTS_ENABLED` (the owner's release step 6.2 of
  `add-solo-bots`).
- **Worker entry**: the entry module no longer exports the bot level string. The Workers runtime
  treats every export of the entry module as a handler and refused to start the built Worker
  locally (`wrangler dev` on `dist/`).

## Capabilities

### Modified Capabilities
- `game-rooms`: rooms are created on the default level.
- `game-map`: no gray-box fallback in production paths; uncovered furniture is drawn, not hidden.

## Impact

- `src/shared/level/levels.ts` (`DEFAULT_LEVEL`, `dressed`, `mapFor`), `src/worker/index.ts`,
  `src/worker/room.ts`, `src/client/game/game.ts`, `src/client/art/dress.ts`.
- Tests: production-binding DO tests (`test/worker/default-level.test.ts`), the stored-room
  migration, the `mapFor` fallback, updated room and bot tests.
- No protocol change. Rollback: set `DEFAULT_LEVEL` back and mark the house gray-box.

## Out of Scope

- Art for the rooms it does not cover yet (dining room, sunroom, cellar, upstairs): that is
  `rich-house-art` with the needs list of `redesign-house-level`.
- Turning `BOTS_ENABLED` on in production (owner approval, `add-solo-bots` 6.2).
- Deploying.
