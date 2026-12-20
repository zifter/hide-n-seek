# Kept designs

Reference material kept from the three.js build for the Babylon.js rebuild
(`openspec/changes/rebuild-on-babylon`). Nothing here is built or run; files move into `src/` as the
rebuild reuses them.

- `ui/`: the approved UI v3 (spec `game-ui`). `styles/tokens.css` holds every colour, type, shape and
  motion value; `fonts/` is Geologica (SIL OFL); `i18n/` the RU and EN tables and glossary; the `.ts`
  files are the screen, HUD and panel layouts as DOM code. The full UI v3 design is in
  `openspec/changes/archive/2026-12-20-redesign-game-ui/design.md`.
- `characters/`: the mouse, the ginger cat with the net and the ghost as procedural three.js code
  (proportions, colours, bones, pose tables, clip timings). The character sheets and acting notes
  are in `openspec/changes/archive/2026-12-20-prime-time-characters/design.md` (spec
  `character-performance`). In the rebuild, Astra workers remake them as detailed skinned GLB assets
  from these references (rebuild-on-babylon design D6).
