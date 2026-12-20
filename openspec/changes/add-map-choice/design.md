# Design: Map choice

## Context

- **Shipped levels** are in `LEVELS` (kitchen pilot, grandma-house), each with a committed stamp.
  - `DEFAULT_LEVEL` is the house.
  - Production ignores a level in the creation body; the dev `?level=` parameter is honoured only
    by a development Worker.
- **Tiers.** `tierForRound(players, roundNumber)` maps 2-5 players to S and 6-8 to M. For 9-10
  players it alternates L and LG by the room's round number, which is global parity.
- **Seeking times** follow the player count (120, 150, 200 s).
- **The bot contract.**
  - `checkBotLevel` recomputes the level and physics hashes of the bundled data and compares them
    with the stamp.
  - The physics hash in the stamp is a hash of source files (`STAMP_SOURCES`). The Worker cannot
    read files, so today it trusts the committed value. Review of PR #22, finding 3.
- **Art** is one pack loaded at boot. The size budget is 8 MB total, with 1.5 MB for the level
  category.

## Goals / Non-Goals

**Goals:** choose the map per room and in solo; keep every round start atomic and deterministic;
make each map's readiness independent; keep the first visit's download within budget.

**Non-Goals:** a second public map (later phases); votes; rotations.

## Decisions

### D1. Registry

`LEVELS[id]` gains:
- `public: boolean`;
- `name` (an i18n key);
- `players: { min, max }`;
- `tiers` (a table from players in the round to a tier id, with `largeAlternation: ["L", "LG"]`
  where a map has both);
- `features: string[]` (for example `"mechanisms"`; empty for the house and the pilot);
- `artPack` (a pack id);
- `preview` (a still image path).

The house is public with players 2-10. The kitchen pilot is private (the fixture) with players
2-10.

### D2. Choice and resolution

- **Room state.**
  - `nextLevel` holds a map id or `"random"`; the default is the default map.
  - `largeRounds` counts large rounds per map, for that map's own L/LG alternation (finding 7: a
    global parity with a forced non-repeat would always give one map L and the other LG).
  - `lastLevel` remembers the previous round's map.
- **`setLevel`** comes from the host only, in the lobby or on results. The server validates:
  - the id is public, or the Worker is a dev Worker;
  - the player range fits the players connected now;
  - every connected client supports the map's features.

  It replies with a reason on refusal (`not_host`, `unknown`, `range`, `client_support`).
- **Round start resolves the map atomically,** in this order, before anything else is committed:
  1. Take the entrants (connected players plus bots).
  2. Resolve `nextLevel`. For «Random», pick among eligible maps (public; range fits; all clients
     support it; bot contract ready when bots are present) using the room RNG at its current
     state. Prefer a map other than `lastLevel` when two or more are eligible.
  3. If a direct choice is no longer eligible, use the default map and set a notice (`map_fallback`
     with the reason).
  4. Compute the tier from the entrants with that map's table and its `largeRounds` parity.
  5. Then commit the roster, tier, RNG advance, spawns and timers together.

  A restore between rounds re-runs the same resolution from stored state.
- **Solo.**
  - The creation body may name a public map or `"random"`.
  - A map whose bot contract is not ready refuses solo creation with `bots_unavailable` and the
    map id. The panel offers the other maps.
  - «Random» in solo skips maps without bot readiness. If none is ready, solo is unavailable, as
    today.
- **Old clients.** Clients declare `features` in their hello message, and a client without the
  field supports none.

### D3. Per-map readiness

- **Stamps and checks.** `level:stamp --level <id>` and `level:check --level <id> --tiers ...`.
- **CI** runs the `level` job as a matrix of map × tier. Each job's cache key hashes the stamp
  sources plus that map's files, so a change to one map runs only its jobs.
- **Binding sources at run time.**
  - The build writes `STAMP_SOURCE_HASH` (the hash of `STAMP_SOURCES` at build time) into the
    bundle.
  - The Worker requires `stamp.physicsHash === STAMP_SOURCE_HASH` and the level hash to match
    before bots run on a map.
  - CI fails if any committed stamp's physics hash differs from the built constant. A stamp can
    therefore never certify sources other than the ones that run.
- **Golden runs** are per map. The pilot's existing pins stay. Each map gets replay checks first
  and pins once stable.

### D4. Art packs and previews

- **Packs.** The pack splits into `shared` (characters, disguise props, UI stills) and one pack per
  map. The house pack is today's level art.
- **Lobby.** Each map shows its still and, when expanded, the overview of compiled boxes (no pack
  needed).
- **Prefetch.**
  - The full pack of a concrete map choice is prefetched after the host has kept it for 3
    seconds.
  - «Random» prefetches nothing until resolution. The resolved map's pack then loads during the
    round intro and hiding.
  - A cold direct join loads the current round's pack first.
- **Switching** maps disposes the previous map's GPU resources once the new map is live.
- **Budget.** `size:check` counts the JavaScript, the shared pack and the largest single map pack,
  against the 8 MB total.
- **Tests:**
  - a cold first visit;
  - a cold direct join into a running round;
  - a changed choice before the prefetch delay (nothing fetched);
  - «Random»;
  - three consecutive map switches with memory checked.

### D5. UI

- **Lobby (host):**
  - a map row with stills and «Random»;
  - maps outside the range are disabled with their range;
  - a reason line when a choice is refused.
- **Lobby (others):** the same row, read-only.
- **Round intro:** names the map. Results show the next map.
- **Solo panel:** a map control next to role, bots and difficulty, remembered.
- All strings are in both languages, and the layout fits safe areas on phones.

## Risks / Trade-offs

- [The house plays less often once more maps exist] → The house stays the default, and the host
  decides.
- [A prefetch wastes data when the host changes the choice] → The 3-second debounce, and «Random»
  never prefetches.
- [Stale stamps after a physics change disable bots on a map] → The binding is checked in CI, so a
  stale stamp fails the PR, not production.

## Migration Plan

- **Additive.** Rooms stored without `nextLevel` use the default map. The protocol additions are
  optional fields and a new message.
- **No new public map** in this change. Nothing changes for players until a later phase makes a
  map public with the owner's approval.
- **Rollback:** remove the picker. Rooms fall back to the default map.
