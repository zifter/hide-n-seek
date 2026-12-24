# The characters

The cat and the mouse are made by scripts in [blender](blender/README.md#the-cat-and-the-mouse), without outside input. Needs Blender 5.3 with `blender` on PATH. From the repository root:

```sh
blender -b --factory-startup --python-exit-code 1 -P assets/blender/characters.py -- cat     # shape, maps and clips, about 3 minutes
blender -b --factory-startup --python-exit-code 1 -P assets/blender/performance.py -- cat    # the clips alone, seconds
npm --prefix assets run characters                                                           # the reference pictures
```

Without a name both are made. `--draft --out /tmp/x` gives a rough model fast. For the pictures run `npm ci` and `npx playwright install chromium` in this directory first; its development dependencies stay separate from the game. `npm run characters` also runs the Khronos validator and draws the shipped GLBs in the light of the rooms ([stage.ts](src/stage.ts)); with `-- --shots shots.json` it takes any other view. Run `npm test` here for the clips and the checker, and `npm run assets:check` at the root for the shipped files.

## Runtime integration

- Load `/assets/character/{mouse,cat}.glb` in metres. Forward is −Z in the right-handed authoring scene. The feet sit at ground level.
- Both LODs share a skin. How far away the lighter one takes over depends on the graphics level (`CHARACTER_LOD_DISTANCE`). Babylon imports the two materials as child meshes per LOD. Pair matching primitive suffixes under `<id>_LOD0` and `<id>_LOD1` when wiring LODs. Only show one level at a time.
- Clone the PBR material named `player` per avatar and set its linear `albedoColor`. It tints the scarf of both and the pack of the mouse. The darker trim comes from the maps.
- Loop `idle`, `walk` and `run`. Play `jump`, mouse `caught` and cat `catch` once. The catch keys at 4.5, 8.25 and 12 frames at 30 fps mark wind-up end, mid-sweep and sweep end. The animation lasts 830 ms. Gameplay owns movement, collision and hit testing.
- The mouse has two 300 ms one-shots. Play `transform` into the object and `revert` on return, with the prop swap at the small end of each clip. The rig stays at positive scale throughout.
- The first-person paw and net are cut out of the cat's own LOD0 (`src/client/scene/fp-net.ts`) by the bones `grip`, `hoop`, `bag`, `hand1`, `fingers1` and `forearm1`. A gun hangs on `grip`, whose −Z runs along the stick; the lantern hangs on `hoop`, the end of the stick. Moving `hoop` makes the stick longer.
- Loop `carry` (500 ms) when moving with cheese or `carryIdle` (2 seconds) when stopped. The overhead cheese is a separate gameplay prop. The pictures show the mouse alone.
- Owner review of `design/assets/{mouse,cat}/` precedes placement in a map.

# Map assets: slots for the GLBs

Every visual asset is a GLB made by an Astra 6.3 worker and accepted by the owner
(`openspec/changes/rebuild-on-babylon/design.md`, D6). The game already places each one: the map
definition (`src/shared/maps/flat.ts`) puts an **asset id** at a **slot** with a position and a yaw, and
owns the collision boxes. Until an asset is accepted, the game draws its boxes as a flat-coloured
placeholder. A GLB never changes collision.

## How an accepted asset plugs in

1. The GLB goes to `public/assets/<asset id>.glb`, for example `public/assets/flat/sofa.glb`.
2. Add it to `public/assets/manifest.json`:
   ```json
   { "assets": { "flat/sofa": { "file": "furniture/sofa.glb", "lodDistance": 6 } } }
   ```
   The client then loads it in place of the placeholder for every slot that uses the id.
3. Turn on the collision boxes in development (`npm run dev`, press **B** or use the **Boxes** button)
   and walk the flat with `?walk=mouse`, `?walk=cat` or `?walk=ghost`. The boxes must match the
   visible surfaces.

## Frame and naming

- Metres. +Y is up. The asset faces **+Z** at yaw 0 (Babylon `rotation.y`). For a sofa, chair or
  armchair, that is the side you sit on; for a cabinet, fridge or stove, the doors.
- The origin is the **bottom centre** of the collision boxes, so the size table below is centred on
  it, except the floor and the wall shelf, whose origins are at floor level (the floor slab spans
  y −0.10…0, the shelf board 1.30…1.35 m). For example, the sofa spans x −1.2…1.2, y 0…0.9,
  z −0.5…0.5, with its back at −z.
- The game attaches a GLB the way the Квартира kit is modelled (`assets/APARTMENT.md`): the glTF
  importer's root keeps its Z reflection and drops its half turn, and the placement's position and
  yaw go on a parent node. `test/client/flat-kit.test.ts` loads every placed GLB that way and checks
  it against its boxes.
- LODs are named nodes: `<part>_LOD0` and `<part>_LOD1`, with the suffix on the node name. The
  loader wires them with `addLODLevel`, and `lodDistance` in the manifest sets the switch distance.
  A node with several primitives loads as `<part>_LOD0_primitive0`, `_primitive1` and so on, and
  each primitive pairs with the same primitive of LOD1, so both levels must have the same primitives
  in the same order.
- PBR metallic-roughness materials. Textures (base colour, normal, ORM) are WebP. The loader
  supports `EXT_texture_webp`, `KHR_texture_transform`, `KHR_mesh_quantization` and
  `KHR_materials_emissive_strength`.
- Shared materials: `"materials": { "oak": { "base": "material/oak-base.webp", "normal": …, "orm": … } }` in
  the manifest (paths under `/assets/`; `normal` and `orm` optional), and a GLB material named `nooks/oak`
  with factors only. The game puts the shared one in its place; if anything is missing, the factors stay.
  Vertex colours (`COLOR_0`, three components) tint it. The textures repeat, so their sides are powers of
  two and the scale is in the UVs.

## The flat's assets

Sizes are the collision boxes in the asset's own frame (x width × y height × z depth). The art
should fill them: every visible solid surface a player can reach needs a box (spec `game-map`).
Class budgets are in design D6.

| Asset id | Class | Slots | Size (m) |
|---|---|---|---|
| `flat/floor` | roomkit | floor | 14.20 × 0.10 × 10.20 |
| `flat/walls` | roomkit | walls | 14.20 × 2.60 × 10.20 |
| `flat/sofa` | large | sofa | 2.40 × 0.90 × 1.00 |
| `flat/wall-shelf` | large | shelf | 1.00 × 0.05 × 0.30 |
| `flat/coffee-table` | large | coffee-table | 1.20 × 0.45 × 0.60 |
| `flat/armchair` | large | armchair | 0.90 × 0.95 × 0.90 |
| `flat/tv-stand` | large | tv-stand | 2.00 × 0.50 × 0.50 |
| `flat/tv` | large | tv | 1.20 × 0.70 × 0.08 |
| `flat/bookcase` | large | bookcase | 1.80 × 1.90 × 0.50 |
| `flat/plant` | small | plant | 0.44 × 0.60 × 0.44 |
| `flat/counter` | large | counter | 2.00 × 0.90 × 0.70 |
| `flat/stove` | large | stove | 0.80 × 0.90 × 0.70 |
| `flat/counter-short` | large | counter-2 | 1.20 × 0.90 × 0.70 |
| `flat/wall-cabinets` | large | cabinets | 4.00 × 0.70 × 0.36 |
| `flat/fridge` | large | fridge | 0.80 × 1.80 × 0.70 |
| `flat/stool` | large | stool | 0.36 × 0.60 × 0.36 |
| `flat/kitchen-table` | large | kitchen-table | 1.60 × 0.77 × 1.00 |
| `flat/chair` | large | chair-w, chair-e | 0.45 × 0.95 × 0.45 |
| `flat/bin` | small | bin | 0.40 × 0.50 × 0.40 |
| `flat/shoe-rack` | large | shoe-rack | 1.20 × 0.40 × 0.30 |
| `flat/wardrobe` | large | wardrobe | 1.80 × 2.20 × 0.60 |
| `flat/bench` | large | bench | 1.40 × 0.45 × 0.40 |
| `flat/coat-stand` | large | coat-stand | 0.12 × 1.80 × 0.12 |
| `flat/washer` | large | washer | 0.60 × 0.85 × 0.60 |

The mouse and the cat with the net (character class) replace `src/client/scene/avatar.ts`, which
exposes the `Avatar` interface: `setPose`, `swing`, `setVisible`, `setGhost`. The feet are at the
origin and the character faces +Z. The mouse body is 0.36 m tall with a 0.16 m radius; the cat is
1.0 m tall with a 0.25 m radius.
