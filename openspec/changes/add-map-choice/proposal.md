# Proposal: Map choice

## Why

Every room plays grandma's house (`default-grandma-house`). The owner wants several maps to choose
from, and a second map is planned: the Branch-Line Halt (`add-halt-s-tier` and the changes after
it).

This is phase 1 of 5. It ships map choice and per-map readiness alone, before any second map is
public. The kitchen pilot serves as the private second map, so everything can be tested now:
choice, «Random», solo, per-map stamps, CI and lazy art packs.

The phases (review of PR #22):
1. `add-map-choice`;
2. `add-halt-s-tier` (a static S tier and the belt);
3. `add-mechanism-lift`;
4. `add-halt-hazards`;
5. `explore-lg-motion`.

## What Changes

- **Host choice.** The host picks the next map in the lobby or on the results screen: any public
  map whose player range fits, or «Random». It applies from the next round. Everyone sees the
  current and the next map.
- **Solo choice.** The solo panel offers the same choice and remembers it on the device.
- **«Random».**
  - The server resolves it at round start with the room's seeded RNG.
  - It prefers a map different from the last round.
  - It counts large rounds (9-10 players) per map, so each map alternates its own L and LG rounds.
- **Atomic round start.** The server resolves and validates the map together with the roster:
  player range, bot readiness and client support. Only then does it commit the tier, the map draw,
  the spawns and the timers. The map draw is its own persisted generator (a seed and a draw count)
  that advances only when a round starts.
- **Fallback.** A chosen map that is not eligible falls back to the default map. If the default is
  not eligible either, the round does not start, and the lobby shows the reason.
- **Per-map readiness.**
  - Each map has its own stamp, CI jobs (map × tier), bot contract result, golden runs and art
    pack.
  - The Worker cannot read source files at run time, so the build writes a constant: the hash of
    a source manifest generated from the import graph. The Worker checks each stamp's `sources`
    against it, as well as its contract, level and physics hashes.
- **Lazy art packs.**
  - The lobby shows a lightweight preview: the compiled boxes and one still per map.
  - The full pack is fetched only once the map is resolved for a round (or for the round in
    progress on a direct join). Nothing is downloaded speculatively.
  - Old GPU resources are released on a switch.
  - The size budget counts the JavaScript, the shared pack and one map pack.
- **Client capability.** A client declares the map features it supports. A map that needs a
  feature some connected client lacks is not eligible: «Random» skips it, and a direct choice is
  refused with a reason.

## Capabilities

### New Capabilities
- `map-selection`: the public maps, who chooses and when, «Random», per-map player ranges and
  tiers, readiness per map, and fallback rules.

### Modified Capabilities
- `game-rooms`: the room remembers its next map, its «Random» state and per-map round counters.

## Impact

- **Shared:** `src/shared/level/levels.ts` (registry fields), `adapter.ts` (per-map tier tables
  and L/LG parity), the protocol (`setLevel`, `nextLevel` in the room view, client capabilities),
  `constants.ts`.
- **Worker:** `src/worker/engine.ts` and `room.ts` (round start resolution, persistence),
  `index.ts` (solo map), `bot-level.ts` (per-map readiness with the build-time source binding).
- **Client:** the lobby and solo panel (`src/client/ui/`), the art loader (`src/client/art/`) and
  the overview preview.
- **Build and CI:** a build step that writes the source hash constant; `scripts/level-check.ts`
  `--level`; the CI matrix; `size-budget.json` per map.

## Out of Scope

- The halt itself (phases 2-5) and any mechanism.
- Map voting and rotations.
- Making the kitchen pilot public. It stays a private fixture.
- Deploying. Production steps need the owner's approval.
