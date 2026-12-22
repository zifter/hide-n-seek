# Квартира · review kit

The [game map](../src/shared/maps/flat.ts) owns placement and collision. The [fixture](src/flat.json) and [candidate manifest](flat-candidates.json) capture its 53 slots. The 19 placed prop models include the hallway lamp, picture and basket. Cheese stays separate for gameplay.

- [Room views and asset gallery](../design/assets/overview/README.md)

## Reproduce

See [Blender sources and bake commands](blender/README.md) for the armchair, room kit, furniture and props. Rebuild them before refreshing their references.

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
