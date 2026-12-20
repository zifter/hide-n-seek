# Tasks

Phase 1 of 5 (`add-map-choice`, `add-halt-s-tier`, `add-mechanism-lift`, `add-halt-hazards`,
`explore-lg-motion`). Starts after Astra's review and the owner's approval of the phased plan.

## 1. Registry and tiers

- [ ] 1.1 Registry fields (`public`, name key, `players`, tier table, `features`, `artPack`, `preview`) for the house (public) and the kitchen pilot (private fixture); verify with unit tests on both tables
- [ ] 1.2 Per-map L/LG alternation by the map's own `largeRounds`; verify with a test of four large «Random» rounds over two maps (each map plays L once and LG once)

## 2. Choice and round start

- [ ] 2.1 `setLevel` (host only, lobby and results), validation with reasons, `nextLevel` in the room view; verify with engine tests for each refusal reason, a late joiner and a reconnect
- [ ] 2.2 Atomic round start: entrants, map resolution (direct, «Random», fallback with a notice), tier, then roster, RNG, spawns and timers; verify with engine tests for players leaving before start, a restore between rounds (same map and tier) and a rejected stale map
- [ ] 2.3 Client `features` in the hello message; eligibility needs every connected client; verify with a test where an old client (no field) makes a feature map ineligible
- [ ] 2.4 Solo: map or «Random» in the creation body, refusal when bots are not ready on that map, «Random» only among ready maps; verify with Worker tests

## 3. Per-map readiness

- [ ] 3.1 `level:stamp` / `level:check` with `--level`; the CI level job as a map × tier matrix with per-map cache keys; verify from CI logs that a change to one map runs only its jobs
- [ ] 3.2 The build writes `STAMP_SOURCE_HASH`; the bot contract requires it to equal each stamp's physics hash; CI fails on a mismatch; verify with a test that edits a stamp source without restamping (the build check fails)
- [ ] 3.3 Golden runs per map (pilot pins kept; house replay-checked); verify `npx vitest run test/engine/golden.test.ts`

## 4. Art packs and UI

- [ ] 4.1 Split the pack into shared and per-map packs; lobby stills and box previews; prefetch after 3 s on a concrete choice; load on resolution; dispose old GPU resources; verify with network logs for a cold first visit, a cold direct join, a changed choice within 3 s, «Random», and three consecutive switches (memory flat), and `npm run size:check`
- [ ] 4.2 Lobby map row (host and read-only), disabled maps with ranges, refusal reasons, the map in the round intro and on results, the solo map control; verify with client tests and the UI Playwright specs in both languages, on desktop and in phone emulation with safe areas

## Workflow follow-up

- Archive after merge. No production deploy without the owner's approval.
