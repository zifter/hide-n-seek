# Tasks

Phase 1 of 5 (`add-map-choice`, `add-halt-s-tier`, `add-mechanism-lift`, `add-halt-hazards`,
`explore-lg-motion`). Starts after Astra's review and the owner's approval of the phased plan.

## 1. Registry and tiers

- [x] 1.1 Registry fields (`public`, name key, `players`, tier table, `features`, `artPack`, `preview`) for the house (public) and the kitchen pilot (private fixture); verify with unit tests on both tables
- [x] 1.2 Per-map L/LG alternation by the map's own `largeRounds`, and «Random» excluding the last map whenever another is eligible; verify with tests: four large «Random» rounds over two maps alternate the maps and each plays L once and LG once; with one eligible map it repeats

## 2. Choice and round start

- [x] 2.1 `setLevel` (host only, lobby and results), validation with reasons, `nextLevel` in the room view; verify with engine tests for each refusal reason, a late joiner and a reconnect
- [x] 2.2 Atomic round start: entrants, eligibility, resolution (direct, «Random» with the persisted `mapRng`, fallback to the default, refusal when nothing is eligible), tier, then one commit of roster, tier, draws, `largeRounds`, `lastLevel`, spawns and timers; verify with engine tests over three eligible maps (house, pilot, a test map): random selection by draws, a failed start that draws nothing, a restore between rounds (same map and tier), players leaving before start, and each refusal reason including `no_map_for_bots`
- [x] 2.3 Client `features` on join, rejoin and solo creation; eligibility needs every connected client; `client_update` for an incompatible late join or rejoin during a feature-map round; verify with tests: an old client (no field) makes a feature map ineligible, and a late join of an old client into a live feature-map round is refused while the round continues
- [x] 2.4 Solo: map or «Random» in the creation body, refusal when bots are not ready on that map, «Random» only among ready maps; verify with Worker tests

## 3. Per-map readiness

- [x] 3.1 `level:stamp` / `level:check` with `--level`; the CI level job as a map × tier matrix keyed by each map's source inputs; verify from CI logs that a change to one map's own files runs only its jobs and a shared change runs all
- [x] 3.2 Per-map source manifests generated from the import graph (the shared graph with `disguise.ts`, plus each level's own graph); the build writes `STAMP_SOURCE_HASH[id]`; the bot contract requires `stamp.sources` to equal its map's hash, as well as `contract`, `level` and `physics`; CI fails on a mismatch; verify with tests: unchanged stamps pass, a constants-only change fails on `physics`, a shared source change fails every map, an edit to one map's module fails only that map
- [x] 3.3 Golden runs per map (pilot pins kept; house replay-checked); verify `npx vitest run test/engine/golden.test.ts`

## 4. Art packs and UI

- [ ] 4.1 (partly done, see the notes below) Split the pack into shared and per-map packs; lobby stills and box previews; full packs only on resolution (no speculative download); dispose old GPU resources; verify with network logs for a cold first visit, a cold direct join, a choice held for a minute then changed (nothing fetched), a fallback, «Random», and three consecutive switches (memory flat), and `npm run size:check` with every current cold-path category
- [x] 4.2 Lobby map row (host and read-only), disabled maps with ranges, refusal reasons, the map in the round intro and on results, the solo map control; verify with client tests and the UI Playwright specs in both languages, on desktop and in phone emulation with safe areas

## Implementation notes (phase 1)

- 1.1–2.4: `src/shared/level/levels.ts` (registry, `tierFor`), `src/shared/level/choice.ts` (pure
  eligibility and resolution), `src/worker/engine.ts` (`setLevel`, the atomic start, features),
  `src/worker/index.ts` (solo map, `/api/features` `botMaps`). Tests: `test/engine/map-choice.test.ts`
  (house, pilot and a test fixture map), `test/worker/bots.test.ts`, `test/shared/protocol.test.ts`.
- `mapRng` is seeded from the engine's random source when «Random» is first chosen (at creation for
  a solo «Random» room) rather than at every room creation: rooms that never use «Random» draw
  nothing extra, so the pinned golden runs keep their intent traces. It is stored with the room and
  advanced only by a committed start, as designed.
- `setLevel` also refuses with `phase` during a round. The lobby's `maps` view lists each choosable
  map with its reason (`range`, `client_support`, `bots`) for the players connected now.
- 3.2: `scripts/stamp-sources.mjs` builds the manifests from value imports (type-only imports carry
  no behaviour and are left out, so a `RoomState` type edit does not need a restamp). The build
  writes `src/shared/level/stamp-sources.gen.ts`; CI checks it is current, and the stamp test fails
  on a stale stamp. Both maps were restamped.
- 3.3: the golden test already runs every registered map; the pilot pins kept their intent traces
  (only the state halves changed, for the new `nextLevel`/`lastLevel` fields).
- 4.1 (partly): no pack download before resolution is implemented and tested for a cold direct
  link to a lobby, a cold direct join into a running round, and the solo panel; the game draws the
  compiled boxes in the lobby until a round resolves its map. Still open, with the first map that has
  its own art (the halt): the physical split into a shared pack and per-map packs, lobby stills,
  the size budget as shared plus the largest map pack, and the switching and memory checks. Every
  map uses the one house pack today, so `size:check` is unchanged.

## Workflow follow-up

- Archive after merge. No production deploy without the owner's approval.
