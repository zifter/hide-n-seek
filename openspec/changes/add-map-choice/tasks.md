# Tasks

Phase 1 of 5 (`add-map-choice`, `add-halt-s-tier`, `add-mechanism-lift`, `add-halt-hazards`,
`explore-lg-motion`). Starts after Astra's review and the owner's approval of the phased plan.

## 1. Registry and tiers

- [ ] 1.1 Registry fields (`public`, name key, `players`, tier table, `features`, `artPack`, `preview`) for the house (public) and the kitchen pilot (private fixture); verify with unit tests on both tables
- [ ] 1.2 Per-map L/LG alternation by the map's own `largeRounds`; verify with a test of four large «Random» rounds over two maps (each map plays L once and LG once)

## 2. Choice and round start

- [ ] 2.1 `setLevel` (host only, lobby and results), validation with reasons, `nextLevel` in the room view; verify with engine tests for each refusal reason, a late joiner and a reconnect
- [ ] 2.2 Atomic round start: entrants, eligibility, resolution (direct, «Random» with the persisted `mapRng`, fallback to the default, refusal when nothing is eligible), tier, then one commit of roster, tier, draws, `largeRounds`, `lastLevel`, spawns and timers; verify with engine tests over three eligible maps (house, pilot, a test map): random selection by draws, a failed start that draws nothing, a restore between rounds (same map and tier), players leaving before start, and each refusal reason including `no_map_for_bots`
- [ ] 2.3 Client `features` on join, rejoin and solo creation; eligibility needs every connected client; `client_update` for an incompatible late join or rejoin during a feature-map round; verify with tests: an old client (no field) makes a feature map ineligible, and a late join of an old client into a live feature-map round is refused while the round continues
- [ ] 2.4 Solo: map or «Random» in the creation body, refusal when bots are not ready on that map, «Random» only among ready maps; verify with Worker tests

## 3. Per-map readiness

- [ ] 3.1 `level:stamp` / `level:check` with `--level`; the CI level job as a map × tier matrix with per-map cache keys; verify from CI logs that a change to one map runs only its jobs
- [ ] 3.2 A source manifest generated from the import graph (with `disguise.ts` and each level's module graph); the build writes `STAMP_SOURCE_HASH`; the bot contract requires `stamp.sources` to equal it as well as `contract`, `level` and `physics`; CI fails on a mismatch; verify with tests: unchanged stamps pass, a constants-only change fails on `physics`, a source-only change fails on `sources`
- [ ] 3.3 Golden runs per map (pilot pins kept; house replay-checked); verify `npx vitest run test/engine/golden.test.ts`

## 4. Art packs and UI

- [ ] 4.1 Split the pack into shared and per-map packs; lobby stills and box previews; full packs only on resolution (no speculative download); dispose old GPU resources; verify with network logs for a cold first visit, a cold direct join, a choice held for a minute then changed (nothing fetched), a fallback, «Random», and three consecutive switches (memory flat), and `npm run size:check` with every current cold-path category
- [ ] 4.2 Lobby map row (host and read-only), disabled maps with ranges, refusal reasons, the map in the round intro and on results, the solo map control; verify with client tests and the UI Playwright specs in both languages, on desktop and in phone emulation with safe areas

## Workflow follow-up

- Archive after merge. No production deploy without the owner's approval.
