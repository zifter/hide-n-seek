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
  - A stamp (`src/shared/level/hash.ts`) has four fields: `contract`, `level` (canonical level
    JSON), `physics` (gameplay constants) and `sources` (a hash of the files in `STAMP_SOURCES`).
  - `checkBotLevel` checks `contract`, `level` and `physics` against the bundle. It cannot check
    `sources`, because the Worker cannot read files.
  - `STAMP_SOURCES` misses transitive inputs: `disguise.ts`, which `validate.ts` uses, and
    `grandma-house.ts`, which the pilot imports. Re-review of PR #22, finding 1.
- **Randomness.** `RoomEngine` draws from an injected `random` (default `Math.random`), which room
  ids and seeds also consume. There is no separate map RNG state to persist. Re-review, finding 4.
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
  - `mapRng = { seed, draws }` is a dedicated generator (mulberry32 from `seed`, advanced `draws`
    times). The seed is set once from the engine's random source when «Random» is first chosen
    (at creation for a solo «Random» room) and stored with the room; rooms that never choose
    «Random» draw nothing extra, so pinned replays keep their bot traces. `draws` increments only
    when a round start commits. A refused or failed start draws nothing, so a restore replays
    exactly.
  - **Rooms stored before map choice** have no `lastLevel` or `largeRounds`. When such a room is
    restored and has already played a round, its `level` is stored as the last map (so the first
    «Random» round never repeats it), and when the round in play or the finished round on results
    was a large round, that map's count is stored so its L/LG alternation continues from the
    recorded tier. This happens at restore, before a lobby visit (which clears the results) or
    another map's round could lose the tier. A never-played lobby has no last map.
- **`setLevel`** comes from the host only, in the lobby or on results. The server validates:
  - the id is public, or the Worker is a dev Worker;
  - the player range fits the players connected now;
  - every connected client supports the map's features.

  It replies with a reason on refusal (`not_host`, `unknown`, `range`, `client_support`, or
  `phase` during a round). The room view lists each choosable map with the reason the players
  connected now could not play it (`range`, `client_support`, `bots`).
- **Next round with settings.** The solo «change settings» form sends the map inside the
  `nextRound` settings, only when the host changed it. The map is checked against the roster the
  settings make (fewer bots may unlock a smaller map), all or nothing with the bot settings.
- **Round start resolves the map atomically,** in this order, before anything else is committed:
  1. Take the entrants (connected players plus bots).
  2. Compute the eligible set: public (or dev); player range fits; every connected client supports
     the map's features; the bot contract is ready when bots are entrants.
  3. Resolve `nextLevel`:
     - **«Random»:** draw from `mapRng` among the eligible maps sorted by id, excluding
       `lastLevel` whenever at least one other eligible map exists (with exactly two eligible
       maps, the other one is chosen). `lastLevel` is drawn only when it is the only eligible
       map.
     - **Direct choice:** use it if it is eligible.
  4. **Fallback:**
     - If the result is not eligible, use the default map when it is eligible, with a notice
       (`map_fallback` and the reason).
     - If the default map is not eligible either, the round does not start. The lobby (or the
       results panel) shows why: `no_map_for_players`, `no_map_for_clients`, or `no_map_for_bots`
       (the host can remove bots or wait for players). A refused map choice is shown there too.
       The fallback notice names both the map played and the reason.
  5. Compute the tier from the entrants with that map's table and its `largeRounds` parity.
  6. Commit together: the roster, tier, `mapRng.draws`, `largeRounds`, `lastLevel`, spawns and
     timers.

  A restore between rounds re-runs the same resolution from stored state. Bots act in a round only
  when that round's own map is offered and passed its bot contract: a restored round on a map that
  failed (while another map passed) keeps its bots still until the round ends.
- **Solo.**
  - The creation body may name a public map or `"random"`; without one, the default map plays. A
    map the Worker does not offer (a private map in production, an unknown id) is refused with
    `unknown_level` and the id, never replaced by another map.
  - The panel always sends its resolved map, even when only one map is offered (it may not be the
    default).
  - A map whose bot contract is not ready refuses solo creation with `bots_unavailable` and the
    map id. The panel offers the other maps.
  - «Random» in solo skips maps without bot readiness. If none is ready, solo is unavailable, as
    today.
- **Client features.**
  - Clients declare `features` on join, on rejoin and in the solo creation body. A client that
    sends none supports none.
  - A late join or a rejoin while the current round plays a map whose features the client lacks
    is refused with `client_update`. The client stops reconnecting, keeps the seat token, settles
    a pending join form with the reason, and shows a reload card; the round continues unchanged.
  - In the lobby, such a client makes those maps ineligible for the next round.

### D3. Per-map readiness

- **Stamps and checks.** `level:stamp --level <id>` and `level:check --level <id> --tiers ...`.
- **CI** runs the `level` job as a matrix of map × tier. Each job's cache key is the map's
  `STAMP_SOURCE_HASH[id]` inputs (the shared files plus that map's own graph, resolved from
  imports, never by filename patterns) plus the lock file and the Node version. A change to one
  map's own files runs only its jobs; a shared input runs every map. The key and the stamp use the
  same per-map inputs, so they cannot disagree.
- **Binding sources at run time.**
  - Source manifests are generated from the import graph, one per map:
    - the shared part covers the validator, compiler, physics and walker entry points and every
      transitive shared module (`disguise.ts`, `los.ts`, `cheese.ts`, constants);
    - each map's part covers that level's own module graph (the pilot's includes
      `grandma-house.ts`).
  - The build writes `STAMP_SOURCE_HASH[id]` for each map: the hash of the shared files plus that
    map's own files, in a fixed order. A map's stamp depends only on what that map's checks used.
  - The Worker requires all of the following before bots run on map `id`:
    - `stamp.contract` equals the contract version;
    - `stamp.level` equals the bundled level hash;
    - `stamp.physics` equals the constants hash;
    - `stamp.sources` equals `STAMP_SOURCE_HASH[id]`.
  - CI fails when a committed stamp's `sources` differs from its map's built constant, so a stale
    stamp fails the PR.
  - Tests:
    - unchanged stamps pass;
    - a constants-only change fails on `physics`;
    - a source-only change to a shared module fails every map;
    - an edit to one map's own module fails only that map, and the other maps' stamps stay
      valid.
- **Golden runs** are per map. The pilot's existing pins stay. Each map gets replay checks first
  and pins once stable.

### D4. Art packs and previews

- **Packs.** The pack splits into `shared` (characters, disguise props, UI stills) and one pack per
  map. The house pack is today's level art.
- **Lobby.** Each map shows its still and, when expanded, the overview of compiled boxes (no pack
  needed).
- **No speculative download.** A map's full pack is fetched only once that map is resolved for a
  round (at round start, during the intro and hiding) or for the round in progress (a direct
  join). A changed choice, «Random» and a fallback never download a pack before resolution. On a
  cold first visit, at most one map pack is fetched per round.
- **Switching** maps disposes the previous map's GPU resources once the new map is live.
- **Budget.** `size:check` keeps every current cold-path category (html, js, css, fonts, decoders,
  manifest, ui, ui-images) and counts the shared pack plus the largest single map pack, against
  the 8 MB total.
- **Tests:**
  - a cold first visit;
  - a cold direct join into a running round;
  - a changed choice, waited on for any time (nothing fetched before resolution);
  - a fallback to the default map (only the default's pack fetched);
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
- [A round's pack loads during the intro] → Packs are within budget, the intro and hiding phases
  cover the load, and the preview uses boxes until the pack is ready.
- [Stale stamps after a physics change disable bots on a map] → The binding is checked in CI, so a
  stale stamp fails the PR, not production.

## Migration Plan

- **Additive.** Rooms stored without `nextLevel` use the default map. The protocol additions are
  optional fields and a new message.
- **No new public map** in this change. Nothing changes for players until a later phase makes a
  map public with the owner's approval.
- **Rollback:** remove the picker. Rooms fall back to the default map.
