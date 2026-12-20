# Kept designs

Reference material kept from the three.js build for the Babylon.js rebuild
(`openspec/changes/rebuild-on-babylon`). Nothing here is built or run; files move into `src/` as the
rebuild reuses them.

- `ui/`: the parts of the approved UI v3 (spec `game-ui`) not yet moved into `src/client/ui`: the
  screen, HUD and panel layouts as DOM code. The tokens, CSS, Geologica fonts and RU/EN tables
  already live in `src/client/ui`. The full UI v3 design is in
  `openspec/changes/archive/2026-12-20-redesign-game-ui/design.md`.
- `characters/`: the mouse, the ginger cat with the net and the ghost as procedural three.js code
  (proportions, colours, bones, pose tables, clip timings). The character sheets and acting notes
  are in `openspec/changes/archive/2026-12-20-prime-time-characters/design.md` (spec
  `character-performance`). In the rebuild, Astra workers remake them as detailed skinned GLB assets
  from these references (rebuild-on-babylon design D6).
