# Character workbench

From this directory run `npm ci`, then `npx playwright install chromium` and `npm run bake`. The development dependencies stay separate from the game. The baker runs a loopback-only server, builds both characters, validates each GLB with the Khronos validator and captures the reimported models under a directional key with PCF shadows, hemispheric fill and ACES. It replaces both GLBs and their ten WebP references.

Use `npm run bake -- --serve` to inspect [mouse](http://127.0.0.1:4174/workbench.html?asset=mouse) or [cat](http://127.0.0.1:4174/workbench.html?asset=cat) locally. The selector switches poses, angle and LOD. The download link saves the generated GLB. Run `npm test` here for checker regression tests and `npm run assets:check` at the repository root for the shipped files.

## Runtime integration

- Load `/assets/character/{mouse,cat}.glb` in metres. Forward is −Z in the right-handed authoring scene. The feet sit at ground level.
- Both LODs share a skin. Babylon imports the two materials as child meshes per LOD. Pair matching primitive suffixes under `<id>_LOD0` and `<id>_LOD1` when wiring LODs. Only show one level at a time.
- Clone the PBR material named `player` per avatar and set its linear `albedoColor`. It tints the mouse scarf and pack or cat collar. The darker trim comes from the atlas.
- Loop `idle`, `walk` and `run`. Play `jump`, mouse `caught` and cat `catch` once. The catch keys at 4.5, 8.25 and 12 frames at 30 fps mark wind-up end, mid-sweep and sweep end. The animation lasts 830 ms. Gameplay owns movement, collision and hit testing.
- Owner review of `design/assets/{mouse,cat}/` precedes placement in a map.
