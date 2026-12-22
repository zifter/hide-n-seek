# Квартира · review kit

The workbench uses the placement and collision arrays from [map PR #34 at 3a20302](https://github.com/zifter/hide-n-seek/blob/3a20302613d8f0a66ae0e3702a3c3ca7c77132d4/src/shared/maps/flat.ts). These arrays are a development fixture. The game map remains authoritative.

- [Room views and asset gallery](../design/assets/overview/README.md)
- [Proposed manifest entries](flat-candidates.json) for the 25 slots, including the two chairs that share one GLB. The files are grouped by budget class. The manifest maps each logical ID such as `flat/sofa` to a file such as `furniture/sofa.glb`. Only merge accepted entries into the game's manifest after owner review.
- The other 18 props have no placement in that map revision. The overview includes proposed dressing positions in `details` in `src/apartment.ts` for review only. The mug, slipper, cactus, book and jar are available as separate disguise assets. The game controls placement and collision.

## Reproduce

See [Blender sources and bake commands](blender/README.md) for the armchair and room kit. Rebuild them before refreshing their references.

Run these commands from `assets/` with Node 22 or newer.

```sh
npm ci
npx playwright install chromium
npm run apartment
npm run typecheck
npm test
npm --prefix .. run assets:check
```

The baker validates each exported GLB with the Khronos validator and reimports it into Babylon for the captures. To iterate on one model and the assembled scene, use `npm run apartment -- sofa overview`. For an interactive stage run `npm run apartment -- --serve` and open [the overview](http://127.0.0.1:4175/workbench.html?asset=overview) or replace the query value with a model name. The selector switches cameras or detail levels.

When the map changes, run `node sync-flat.mjs ../src/shared/maps/flat.ts` from this directory. The script updates the review fixture and candidate file mapping. Recheck the doors, walls and furniture against the new slots, then rebake and rerun the tests. The room shell uses the shared wall boxes. Window frames, wallpaper, trim, rugs and the open door surrounds are decorative. The ceiling in interior views follows the scene's separate ceiling plane.

## Frames and tolerances

The map uses metres and local +Z forward. Its loader replaces the glTF import root quaternion with placement yaw and retains the Z reflection. The workbench matches this transform for the exported geometry, captures and tests. The floor and walls use the flat centre at (7, 0, 5). The shelf's placement is at floor level with the board at 1.30–1.35 m above that origin.

The tests compare both LOD bounds against each slot and every non-room vertex against its collision boxes with 10 mm tolerance. The room check covers the combined bounds, allowing up to 45 mm exterior trim on the walls. The collision overview shows the actual boxes. The complete room kit is one floor and one wall GLB covering all three rooms, with a combined budget below a single room allowance.
