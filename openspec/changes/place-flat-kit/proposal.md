# Proposal: Place the Квартира kit in the game

## Why

The owner accepted the Квартира room kit, furniture and props (PR #35) and the game shipped to
nooks.zifter.dev, but every placement still draws its collision boxes as flat placeholders: the
game's asset manifest is empty, so no furniture GLB is requested. The kit was also built against
an earlier map revision (3a20302), whose asset frame differs from the one the client uses now: the
kit keeps the glTF importer's Z reflection but not its half turn, and has the floor and the wall
shelf origins at floor level. Loaded with the current frame, the sofa, armchair and chairs would
face the wall and the inner walls would be turned around.

## What Changes

- **Manifest**: `public/assets/manifest.json` lists the 24 asset ids the flat places (room kit,
  22 furniture pieces, the plant and the bin), each with its file and LOD switch distance (6 m for
  furniture, 4 m for small props, no LOD for the room kit), as proposed in
  `assets/flat-candidates.json`.
- **Asset frame**: a placed GLB keeps the importer's Z reflection and drops its half turn; the slot
  position and yaw go on a parent node. This is the frame the kit is modelled and tested in.
- **Map**: the floor placement origin moves from −0.10 m to 0 and the wall shelf origin from
  1.30 m to the floor, with the same boxes in world space. Collision, waypoints and spots do not
  change.
- **Colliders**: as before, once a placement's GLB has loaded, its placeholder boxes are removed
  and the boxes stay as colliders only (visible in development with the collision toggle). A
  placement whose GLB fails to load keeps its placeholder.
- **Tests**: every flat placement has a manifest entry, the cold download of the GLBs stays under
  6 MB (with the 2 MB client cap, under 8 MB), and each GLB loaded and attached the way the game
  does it lies on its boxes, vertex by vertex for furniture, which a half turn fails.

The 18 other props of the kit (disguise objects and dressing) have no placement in the map yet and
are not loaded.

## Impact

- `public/assets/manifest.json`, `src/client/scene/map-view.ts`, `src/client/scene/assets.ts`,
  `src/shared/maps/flat.ts`, `assets/README.md`, tests in `test/client` and `test/shared`.
- No protocol, server or physics change.
