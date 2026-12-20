# Tasks

Implementation starts only after Codex Astra's plan review and the owner's approval of the design.
Group 1 is the kitchen pilot (design D11), shared as group 1 with `redesign-house-level` and
`add-solo-bots`. Groups 2-6 start only after the pilot gate (1.8), with the estimate revised there.

## 1. Kitchen pilot (shared gate)

- [x] 1.1 Read the `LevelDef` of `redesign-house-level` (d830e08): `instances` with `artId`, `variant`, `transform`, `solid` and `colliders`; zones with `bounds` as box lists, neighbours and `mood`; `openings` (windows with `sill` and `top`, doors, gaps, gates); `lamps` with `artId`; `props` with one `artId` and one `variant`; hide spots with `cover`; `nav.nodes` and `nav.moves`; the tier compiled for the round (S, M, L, LG); verify loader unit tests on the pilot kitchen data and `openspec validate rich-house-art --strict`
  - Done: the asset build, the level art check and the client dresser read the kitchen `LevelDef` (instances with `artId`, `variant`, `solid`, `colliders`; zones; window openings with `sill` and `top`; lamps; per-instance props; hide spots with `cover`; nav); covered by `test/scripts/check-level.test.ts` and `test/scripts/assets-build.test.ts`; `openspec validate --all --strict` is green.
- [x] 1.2 Source lock and evidence chain for the packs the kitchen uses: `assets:fetch` with `sources.lock.json`, license texts in `assets/licenses/`, `assets:build` writing `provenance.json`, and `assets:check` in CI; verify the check fails on fixtures with a missing provenance record, a changed archive hash, a changed license text and a non-CC0 license, and passes on the kitchen set
  - Done: `assets/sources.lock.json` (KayKit Restaurant Bits and Furniture Bits, CC0, pinned commits, per-file SHA-256), `assets/licenses/`, `npm run assets:fetch`, `assets:build` writing `public/assets/provenance.json`, `npm run assets:check` in CI; fixtures in `test/scripts/assets-check.test.ts`.
  - Review fix: `assets:check` requires complete per-file evidence: inputs, steps and tool versions on every shipped file, only known kinds of input with their hashes, generator scripts matching their recorded git blob, and every catalog part's source files listed for the GLB (fixtures in `test/scripts/assets-check.test.ts`).
  - Re-review fix: the texture dependencies of every catalog part (its pack's locked palette textures) must be listed as inputs of the GLB.
- [x] 1.3 Minimal pipeline for the kitchen (catalog, gltf-transform steps, hashed output, manifest with byte counts) and the CI rebuild check; verify two clean builds give identical hashes
  - Done: `scripts/assets/build.ts` (catalog, merge, palette downscale, dedup, weld, meshopt, hashed GLB, manifest with bytes and triangles) and `npm run assets:rebuild-check` in CI. Finding: zlib output differs between Node majors, so the build pins the Node major of `.nvmrc`.
- [x] 1.4 Dressing of the pilot kitchen from the `redesign-house-level` data with world-space AO per placed item, static sun shadow, lamp pools, the procedural mouse with idle, run and crouch clips, and the five props with variants; verify screenshots at mouse and seeker height at Low and Medium attached to the PR, and the AO seam test
  - Done: `src/client/art/` (dresser, characters, quality); world-space AO baked per placed item and architecture panel, static sun shadow, lamp pool, the mouse (idle, run, crouch, crouch walk) and the cat seeker, the five prop kinds with variants. AO seam test in `test/scripts/assets-build.test.ts`. Screenshots at mouse and seeker height at Low, Medium and High went to the owner outside the repository (paths in the PR).
- [x] 1.5 Gap and sightline checks (`assets:check-level`) on the kitchen, with sightlines to 16 m evaluated against what is drawn at each quality level (zone culling, LOD per distance, draw distance, cover never culled); verify each check fails on a fixture with one deliberate error (art blocking a crouch move, a solid item without colliders, a window segment wrongly counted, a false opening, a catchable-but-invisible spot, cover in a culled zone, a LOD that opens a gap, distance-culled cover) and the kitchen report is attached to the PR
  - Done: `npm run assets:check-level` in CI with eight deliberate-error fixtures in `test/scripts/check-level.test.ts`; the kitchen report is in the PR. It found real issues that were fixed: KayKit table, chair and stool legs that did not match their colliders (now generated at their exact collider sizes), a dresser cornice outside its collider, and props standing on hide spots.
- [x] 1.6 Size check (`size:check`) covering bundles, fonts, decoders, manifest and kitchen assets, with `size-budget.json`; verify it fails when the budget is lowered below the current total and prints the per-category table
  - Done: `npm run size:check` with `size-budget.json` (CI, `--no-build` after the build step); `test/scripts/size-check.test.ts`.
- [ ] 1.7 GPU memory accounting in the stats overlay and the build (textures by uploaded format with mipmaps and fallback to RGBA8, geometry after decoding with instance and AO attributes, render targets, shadow maps, skinning) and device measurement on the reference phones (Galaxy A52 class, iPhone 11) with 10 characters in the kitchen (bots from `add-solo-bots` 1.6 or `npm run bots`): frame time, draw calls, triangles, GPU bytes by category, total tab memory sampled every 10 s over a run of at least 190 s with the minute-1 (50-70 s) and minute-3 (170-190 s) medians; verify the overlay's numbers match the build's per-zone totals within 5% and the device numbers are recorded in `docs/playtest.md` and the PR
  - Pilot status: GPU memory accounting in the stats overlay (`src/client/art/stats.ts`, unit test) and in the build manifest are done, and the 190 s run in Chrome phone emulation is in the PR. Not done: the measurement on the reference phones (Galaxy A52 class, iPhone 11), which needs the devices (procedure in `docs/playtest.md`).
- [ ] 1.8 Pilot gate (shared with `redesign-house-level` and `add-solo-bots`): the owner approves the style (palette, materials, light, mouse look, seeker identity) and the coordinator receives the measurements, any budget changes, and a revised estimate for groups 2-6; continue only after both approvals, recorded in the PR
  - Pilot status: waiting for the owner (style) and the coordinator (measurements, estimate); screenshots and the video are delivered outside the repository.

## 2. Pipeline completion

- [ ] 2.1 Extend the lock, catalog and build to all packs and items the full level uses, with LODs and KTX2 where useful; verify `assets:check`, the rebuild check and `size:check` pass in CI
- [ ] 2.2 Dev stats overlay with draw calls, triangles, textures, geometries, GPU byte estimates per zone and frame time; verify its byte numbers match the manifest totals for a loaded zone within 5%

## 3. Characters and props

- [ ] 3.1 Complete the mouse clips (jump, carry, caught, ghost; there is no crouch walk since `remove-crouch`), the seeker character with the net (idle, walk, wind-up, swing) and the bot marker (antenna on the ear band and the seeker's hat); verify a unit test checks triangle counts (each at most 3k) and clip names, and a screenshot of two bots sharing a color shows both markers
- [ ] 3.2 Client character controller: clip selection from interpolated state and swing events, player color on accessories, blob shadows, half-rate animation beyond 15 m; verify unit tests for clip selection and a manual check with bots in a room
- [ ] 3.3 Variant identity: props carry one `artId` and one `variant` each in level data, snapshots of disguised hiders carry the copied prop's variant (optional field), and disguises render the same model, variant, scale and material; verify the identity test (D7) and the `hider-disguise` "Variant copied" scenario in a DO plus client test
- [ ] 3.4 Final art for cheese, holes, crumbs, doors, lamps, traps and poppers; verify each model's bounds against its gameplay size in a unit test and a screenshot set in the PR

## 4. Level dressing

- [ ] 4.1 Dressing builder for the full level: per-zone static merge, instancing, interactive objects, zone visibility; verify unit tests for batching counts on a fixture level and a manual check that far zones are hidden
- [ ] 4.2 World-space AO bake for the full level, keyed by level and catalog hash, applied to merged, instanced and interactive items; verify the seam test across all zone borders and the instanced-versus-merged AO test
- [ ] 4.3 Lighting for all zones: shadow modes, lamp pools with prank flicker, per-zone fog, sky dome, FXAA and MSAA; verify screenshots per quality level in every zone attached to the PR
- [ ] 4.4 Dress every zone of the redesigned level; verify `assets:check-level` (bounds, gaps, false gaps, sightlines to 16 m through culling, LODs and draw distance at every quality level) passes for the full level in CI
- [ ] 4.5 Loading from the first likely entry point (solo panel, direct room link join form, lobby) as one shared load with progress, collision-box fallback, swap-in and retry; verify unit tests that each entry point starts the load once and never twice, a manual test with Slow 3G throttling, and a test that a failed asset keeps the fallback

## 5. Settings, HUD and performance

- [ ] 5.1 Quality setting (Auto/Low/Medium/High) with auto step-down at sustained below 30 fps (median frame time above 1000/30 ms (about 33.33 ms) over a sliding 5 s window, 3 s grace after load or change); verify unit tests for a sustained drop, a 2 s spike that does not step down, the two-step limit and the stored setting, and both languages have the new strings
- [ ] 5.2 HUD readability and the seeker's styled waiting view; verify screenshots over the brightest and darkest zones
- [ ] 5.3 Reference phone test of the full level with 10 players, at least 190 s per device at Medium and Low, including GPU memory by category and the minute-1 and minute-3 tab memory medians; verify the `player-controls` mobile performance and memory scenarios and record the numbers in `docs/playtest.md` and the PR

## 6. Release

- [ ] 6.1 `art=new` client setting (dev on, production off), the old renderer kept only as the loading fallback; verify the build with the setting off renders the old look and with it on the new one
- [ ] 6.2 Owner approval step: the owner approves switching production to the new art after 5.3; no production deploy without that approval
