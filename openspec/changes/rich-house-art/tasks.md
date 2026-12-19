# Tasks

Implementation starts only after Codex Astra's plan review and the owner's approval of the art
direction (style frame in 2.2). Groups 1-3 do not need the final level; group 4 needs the level data
of `redesign-house-level`.

## 1. Alignment and pipeline

- [ ] 1.1 Align the level data fields this change reads (dressing entries: art id, transform, variant, solid or decor, zone; zones with neighbours and lighting mood; lamp and window anchors) with `redesign-house-level` and update design D4; verify by a review comment from the level-design worker and `openspec validate rich-house-art --strict`
- [ ] 1.2 Add `scripts/fetch-asset-sources.mjs` (pinned URLs and SHA-256 for the CC0 packs into git-ignored `assets/src/`), `assets/LICENSES.md`, `assets/ledger.json` and `npm run assets:check` in CI; verify the check fails on a test file without a ledger entry and passes on the real set
- [ ] 1.3 Add `scripts/build-assets.mjs` (gltf-transform: dedupe, prune, weld, join, quantize, meshopt, LODs, WebP/KTX2, palette remap, hashed names, manifest) and a CI rebuild check; verify two clean builds give identical hashes and a test glb decodes in the client loader
- [ ] 1.4 Add the dev stats overlay (draw calls, triangles, textures, geometries, frame time) extending the FPS meter; verify it shows numbers matching `renderer.info` and is hidden by default

## 2. Style frame (owner gate)

- [ ] 2.1 Build one fully dressed sample room (kitchen corner) from the catalog on the current gray-box data, with lighting D5 at all three quality levels; verify screenshots at mouse height and seeker height on desktop and in phone emulation are attached to the PR
- [ ] 2.2 Owner approval step: the owner approves the style frame (palette, materials, lighting, mouse and seeker look) before groups 3-5 continue; record the decision in the PR

## 3. Characters and props

- [ ] 3.1 `scripts/build-characters.ts`: procedural mouse and seeker meshes, bone rigs and clips (design D6) exported to glTF; verify a unit test checks triangle counts (mouse at most 3k, seeker at most 3k) and clip names, and the clips play in a dev viewer page
- [ ] 3.2 Client character controller: clip selection from interpolated state (speed, posture, airborne, carrying, caught, ghost, swing events), player color on accessories, blob shadows, half-rate animation beyond 15 m; verify unit tests for clip selection and manual check with `npm run bots` in a room
- [ ] 3.3 Disguise props (5 kinds, 2-3 variants, exact `PROP_SIZE`), cheese, holes, crumbs, net, doors, lamps, traps and poppers; disguises reuse the prop model with the existing flaw; verify a unit test that each prop model's bounds match `PROP_SIZE` within 1 cm and the `hider-disguise` "Same art as the real prop" scenario in a manual side-by-side screenshot

## 4. Level dressing

- [ ] 4.1 Dressing builder from level data: per-zone static merge, instancing for repeated clutter, interactive objects separate, zone visibility; verify unit tests for batching counts on a fixture level and manual check that far zones are hidden
- [ ] 4.2 Art-collision check (`npm run assets:check-level`) in CI; verify it fails on a fixture with an oversized model and passes on the real level
- [ ] 4.3 Lighting: AO bake in the asset build, sun with static and dynamic shadow modes, lamp pools with prank flicker, per-zone fog, sky dome, FXAA/MSAA; verify screenshots for each quality level in three zones attached to the PR
- [ ] 4.4 Dress every zone of the redesigned level with the catalog (clutter density as listed by `redesign-house-level`); verify the stats overlay budget in each zone at Medium in desktop phone emulation, recorded in the PR
- [ ] 4.5 Loading in the lobby with progress, collision-box fallback, swap-in and retry; verify a manual test with network throttling (Slow 3G) and a test that a failed asset keeps the fallback

## 5. Settings, HUD and performance

- [ ] 5.1 Quality setting (Auto/Low/Medium/High) in the pause menu with auto step-down; verify unit tests for the auto logic and the stored setting, both languages have the new strings
- [ ] 5.2 HUD readability (backdrop or outline) and the seeker's styled waiting view; verify screenshots over the brightest and darkest zones
- [ ] 5.3 Download budget check in CI (first-round download at most 8 MB compressed); verify CI output lists the total
- [ ] 5.4 Reference phone test (Galaxy A52 class and iPhone 11) with 10 players via `npm run bots`, 3 minutes per device at Medium and Low; verify the `player-controls` mobile performance scenarios and record the numbers in `docs/playtest.md` and the PR

## 6. Release

- [ ] 6.1 `art=new` client setting (dev on, production off) and removal of the old renderer except as the loading fallback; verify the build with the setting off renders the old look and with it on the new one
- [ ] 6.2 Owner approval step: the owner approves switching production to the new art after 5.4; no production deploy without that approval
