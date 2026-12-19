# Tasks

Implementation starts only after Codex Astra's plan review and the owner's approval of the design.
Group 1 is the kitchen prototype (design D11), built together with group 1 of `add-solo-bots`.
Groups 2-6 start only after the prototype gate (1.8), with the estimate revised there.

## 1. Kitchen prototype (gate)

- [ ] 1.1 Align the level data fields this change reads (dressing entries with art id, variant, transform, solid or decor, zone; zones with neighbours and lighting mood; lamp and window anchors; navigation edges and hiding spots for the checks) with `redesign-house-level` and update design D4; verify by a review comment from the level-design worker and `openspec validate rich-house-art --strict`
- [ ] 1.2 Source lock and evidence chain for the packs the kitchen uses: `assets:fetch` with `sources.lock.json`, license texts in `assets/licenses/`, `assets:build` writing `provenance.json`, and `assets:check` in CI; verify the check fails on fixtures with a missing provenance record, a changed archive hash, a changed license text and a non-CC0 license, and passes on the kitchen set
- [ ] 1.3 Minimal pipeline for the kitchen (catalog, gltf-transform steps, hashed output, manifest with byte counts) and the CI rebuild check; verify two clean builds give identical hashes
- [ ] 1.4 Kitchen dressing from level data (the redesigned kitchen if ready, otherwise a dressing fixture over the gray-box kitchen) with world-space AO per placed item, static sun shadow, lamp pools, the procedural mouse with idle, run and crouch clips, and the five props with variants; verify screenshots at mouse and seeker height at Low and Medium attached to the PR, and the AO seam test
- [ ] 1.5 Gap and sightline checks (`assets:check-level`) on the kitchen; verify each check fails on a fixture with one deliberate error and the kitchen report is attached to the PR
- [ ] 1.6 Size check (`size:check`) covering bundles, fonts, decoders, manifest and kitchen assets, with `size-budget.json`; verify it fails when the budget is lowered below the current total and prints the per-category table
- [ ] 1.7 Measure on the reference phones (Galaxy A52 class, iPhone 11) with 10 characters in the kitchen (bots from `add-solo-bots` 1.3 or `npm run bots`): frame time, draw calls, triangles, GPU texture and geometry bytes, total tab memory after load and after 3 minutes; verify the numbers are recorded in `docs/playtest.md` and the PR
- [ ] 1.8 Prototype gate: the owner approves the style (palette, materials, light, mouse look, seeker identity) and the coordinator receives the measurements, any budget changes, and a revised estimate for groups 2-6; continue only after both approvals, recorded in the PR

## 2. Pipeline completion

- [ ] 2.1 Extend the lock, catalog and build to all packs and items the full level uses, with LODs and KTX2 where useful; verify `assets:check`, the rebuild check and `size:check` pass in CI
- [ ] 2.2 Dev stats overlay with draw calls, triangles, textures, geometries, GPU byte estimates per zone and frame time; verify its byte numbers match the manifest totals for a loaded zone within 5%

## 3. Characters and props

- [ ] 3.1 Complete the mouse clips (crouch walk, jump, carry, caught, ghost) and the seeker character with the net (idle, walk, wind-up, swing); verify a unit test checks triangle counts (each at most 3k) and clip names
- [ ] 3.2 Client character controller: clip selection from interpolated state and swing events, player color on accessories, blob shadows, half-rate animation beyond 15 m; verify unit tests for clip selection and a manual check with bots in a room
- [ ] 3.3 Variant identity: props carry variants in level data, snapshots of disguised hiders carry the copied prop's variant (optional field), and disguises render the same model, variant, scale and material; verify the identity test (D7) and the `hider-disguise` "Variant copied" scenario in a DO plus client test
- [ ] 3.4 Final art for cheese, holes, crumbs, doors, lamps, traps and poppers; verify each model's bounds against its gameplay size in a unit test and a screenshot set in the PR

## 4. Level dressing

- [ ] 4.1 Dressing builder for the full level: per-zone static merge, instancing, interactive objects, zone visibility; verify unit tests for batching counts on a fixture level and a manual check that far zones are hidden
- [ ] 4.2 World-space AO bake for the full level, keyed by level and catalog hash, applied to merged, instanced and interactive items; verify the seam test across all zone borders and the instanced-versus-merged AO test
- [ ] 4.3 Lighting for all zones: shadow modes, lamp pools with prank flicker, per-zone fog, sky dome, FXAA and MSAA; verify screenshots per quality level in every zone attached to the PR
- [ ] 4.4 Dress every zone of the redesigned level; verify `assets:check-level` (bounds, gaps, false gaps, sightlines) passes for the full level in CI
- [ ] 4.5 Loading in the lobby with progress, collision-box fallback, swap-in and retry; verify a manual test with Slow 3G throttling and a test that a failed asset keeps the fallback

## 5. Settings, HUD and performance

- [ ] 5.1 Quality setting (Auto/Low/Medium/High) with auto step-down; verify unit tests for the auto logic and the stored setting, and both languages have the new strings
- [ ] 5.2 HUD readability and the seeker's styled waiting view; verify screenshots over the brightest and darkest zones
- [ ] 5.3 Reference phone test of the full level with 10 players, 3 minutes per device at Medium and Low, including memory after load and after 3 minutes; verify the `player-controls` mobile performance and memory scenarios and record the numbers in `docs/playtest.md` and the PR

## 6. Release

- [ ] 6.1 `art=new` client setting (dev on, production off), the old renderer kept only as the loading fallback; verify the build with the setting off renders the old look and with it on the new one
- [ ] 6.2 Owner approval step: the owner approves switching production to the new art after 5.3; no production deploy without that approval
