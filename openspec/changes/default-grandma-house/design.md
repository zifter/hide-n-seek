# Design: Rooms play grandma's house by default

## Context

See the proposal for what production showed and why. This change switches the default map as the
`redesign-house-level` migration plan (step 4) foresaw, by the owner's decision of 2026-12-20,
before every room of the house has art. It supersedes the `rich-house-art` migration note that
kept the new renderer behind a production-off setting.

## Decisions

### D1. One default level, chosen by the Worker
`DEFAULT_LEVEL = "grandma-house"` lives with the shipped levels. The Worker sets it on every new
room (`CreateOptions.level`). Only a development Worker (`DEV`) honours another shipped level named
in the body (the dev `?level=` parameter); production always plays the default. The engine keeps its
tests' default (the MVP map when no level is given), so the hundreds of engine tests that place
players on MVP coordinates keep working; the production path never creates a room without a level.

### D2. What you see is what you walk on
The architecture panels cut the same slab holes as the compiler (`slabHoles()`, shared): no floor is
drawn over an open stair or a floor slot, and no ceiling under one. The art has no stair models
yet, so the compiled step boxes (and boxed stairwells) are drawn in floor wood. A geometry test
checks, for every tier, that every drawn floor and ceiling cell has a slab under it and every slab
is drawn, and that the steps are drawn where the physics has them.

### D2a. Placeholders instead of missing furniture
The art pack covers the kitchen, the living room and the hall. Furniture with no art item is drawn
as its own collision boxes (`instanceBoxes`) in one placeholder material, batched with the static
geometry. Visible collision is the rule: a player never bumps into nothing. The dressed parts count
the placeholders for the stats overlay.

### D3. No gray-box fallback in production
- Client: `mapFor()` maps an unknown or missing level to the default house; the game starts on the
  default house and dresses it at once; `setLevel()` normalizes unknown ids to the default.
- Server, legacy policy: a stored room without a level adopts the default house when the Room loads
  it. A round in progress is ended first as interrupted ("cold": no points, as after a restart
  without a usable checkpoint), so server and clients never play different maps. Every round end
  and every round start also adopts the default when a room has no level, so no later round runs
  on the MVP map even without another load.

### D4. Bots on the default house
The bot level is the default house. `checkBotLevel(level)` checks the level the room plays and
caches per level. The Room itself runs the check for its own level at creation and at every load
(before it wakes the stored state, for the level it will play: the stored one or the default; waking may end a round, and a round end removes every bot
while bots are off),
and allows bots only when `BOTS_ENABLED` is on and the check passes, so a room with friends on a
level whose stamp does not match keeps its level for humans but never adds or runs bots.

### D5. Lobby establishing view
The lobby and results screens show a dollhouse cutaway of the room's level: the camera circles high
above one open floor at a time, everything above that floor's ceiling is clipped away, and tiers
with more than one storey take turns between their floors. The room view carries the tier to draw outside a round
too: in the lobby the tier the next round would get with the players connected now, on the results
screen the finished round's tier (kept in the results). The cutaway never runs under the round's
final playback. The old view stood in the middle of the
level's bounds at eye height, which on the house is inside a wall.

## Risks / Trade-offs

- Rooms without art show placeholder boxes. Accepted by the owner; the art backlog is tracked in
  `redesign-house-level/art-needs.md`.
- The dressed house loads the art pack for every room (as the kitchen pilot did). The download
  budget is checked in CI (`size:check`).

## Migration Plan

Deploy is the owner's step. Rooms stored before the deploy adopt the house when they load; a round
in progress at that moment ends as interrupted.
Rollback: set `DEFAULT_LEVEL` to `kitchen-pilot` or mark the house gray-box.
