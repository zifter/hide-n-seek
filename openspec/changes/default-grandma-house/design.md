# Design: Rooms play grandma's house by default

## Context

See the proposal for what production showed and why. This change switches the default map as the
`redesign-house-level` migration plan (step 4) foresaw, by the owner's decision of 2026-12-20,
before every room of the house has art. It supersedes the `rich-house-art` migration note that
kept the new renderer behind a production-off setting.

## Decisions

### D1. One default level, chosen by the Worker
`DEFAULT_LEVEL = "grandma-house"` lives with the shipped levels. The Worker sets it on every new
room (`CreateOptions.level`), unless the body names another shipped level. The engine keeps its
tests' default (the MVP map when no level is given), so the hundreds of engine tests that place
players on MVP coordinates keep working; the production path never creates a room without a level.

### D2. Placeholders instead of missing furniture
The art pack covers the kitchen, the living room and the hall. Furniture with no art item is drawn
as its own collision boxes (`instanceBoxes`) in one placeholder material, batched with the static
geometry. Visible collision is the rule: a player never bumps into nothing. The dressed parts count
the placeholders for the stats overlay.

### D3. No gray-box fallback in production
- Client: `mapFor()` maps an unknown or missing level to the default house; the game starts on the
  default house and dresses it at once; `setLevel()` normalizes unknown ids to the default.
- Server: a stored room without a level moves to the default house when the Room loads it, if no
  round is running (a running round finishes on the map its players stand on).

### D4. Bots on the default house
The bot level is the default house. `checkBotLevel(level)` checks the level the room plays and
caches per level, so a dev room on another shipped level is checked against its own stamp.

## Risks / Trade-offs

- Rooms without art show placeholder boxes. Accepted by the owner; the art backlog is tracked in
  `redesign-house-level/art-needs.md`.
- The dressed house loads the art pack for every room (as the kitchen pilot did). The download
  budget is checked in CI (`size:check`).

## Migration Plan

Deploy is the owner's step. Rooms stored before the deploy move to the house between rounds.
Rollback: set `DEFAULT_LEVEL` to `kitchen-pilot` or mark the house gray-box.
