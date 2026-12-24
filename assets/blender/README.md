# Armchair

From the repository root with Blender 5.3.1 and libwebp available, run

```sh
blender -b --factory-startup --python-exit-code 1 -P assets/blender/armchair.py
cd assets
npm run apartment -- armchair
```

The Python source writes the armchair under `public/assets/furniture`, reimports the GLB and renders the three PNGs in `~/nooks-media/blender`. The workbench reads the Blender output for the reference images. With `-- --preview` Blender renders smaller images to the temporary directory. CPU Cycles is the default.

The seat and backrest have custom rounded grids. The welts follow their nearest surface points. The packed base and ORM islands share the first UV set. A second UV set repeats the yarn normal at cloth scale. A deterministic hemisphere sampler traces 96 rays per vertex against the high-detail mesh for local occlusion. All materials are original. No external images or HDRIs are used.

## Room shell

Install the locked developer dependencies in `assets/`. From the repository root run

```sh
blender -b --factory-startup --python-exit-code 1 -P assets/blender/flat.py -- floor walls
npm --prefix assets run apartment -- floor walls overview
```

The Blender source reads the existing dimension tables through `profiles.mjs`, builds the surfaces in metres, computes tangents, bakes the materials and writes the two GLBs. Position streams remain floats for placement tests. UVs, tangents and normals use the existing quantization extension. The workbench reimports the finished files.

The second UV set packs a separate chart for each panel and turned surface, with eight pixels of edge extension. The bake samples a floor field and eight wall elevations. The two 1024² ambient images use WebP quality 96, with sRGB encoding applied to half the multiplier. A hemisphere of 48 cosine-weighted rays samples the room and fixed placement boxes, with a colour return from the hit surfaces. The minimum linear multiplier is 0.47 before encoding. Direct sun and dynamic shadows are excluded. The renderer applies these maps only to ambient light.

## Furniture and props

Run the following from the root after refreshing the [placement fixture](../APARTMENT.md).

```sh
blender -b --factory-startup --python-exit-code 1 -P assets/blender/flat.py --
npm --prefix assets run apartment
```

With no IDs the script builds every static asset except the separately sculpted armchair. Pass individual IDs after `--` to iterate. Rebuild floor and walls together after any placement change. The profile tables in `assets/src` describe sizes and parts. Blender builds both detail levels, adds finishing details from `furnish.py`, and bakes occlusion into vertex colours. Furniture uses 256² maps and props use 128². Each GLB embeds the common procedural palette at its own resolution so standalone loads need no additional requests.

The sofa uses custom rounded grids. The same profile drives the welts and button depressions. The upper faces have a separate crown and the normals follow its slope. The trim, opaque mirror, single-sided flush ceiling lights and paired harbour prints live in the walls mesh. They use the room lighting without adding dynamic lights or reflection probes.
## House furniture and the shared materials

House models hold no textures. A primitive names a shared material (`nooks/oak`) and the loader binds the maps that `manifest.json` lists under `materials`. All sources are generated here; there is no third-party input.

```sh
blender -b --factory-startup --python-exit-code 1 -P assets/blender/materials.py -- [key ...]
npm --prefix assets run house -- furniture/armchair            # the reference images in design/assets
npm --prefix assets run house -- furniture/armchair --out /tmp/x --view 30,20,2   # any other view
```

- `materials.py` makes the maps and `materials.json` (tile size and average look). A new material is a function that calls `save()` with periodic arrays. Add it to `manifest.json` as well. Wool, linen, paint and enamel are near white and take their colour from the tint.
- `kit.py` is the modelling and export module; its header explains the frame, the units and the tint. Every surface says which way is out, because the game culls back faces.
- Each material in a model is a draw call: use two, at most three. A glow counts on top.
- Texture scale: cloth about 4000 px/m, the rest about 1000 px/m. `u` runs along the wood grain.
- Vertex colour is tint times baked occlusion, with three components. With four the importer draws the mesh as transparent.
- `kit.export(..., glow=...)` gives one material its own light: an emissive map over black, for fire. Nothing else may carry a texture.

### Boiler room and cellar

```sh
blender -b --factory-startup --python-exit-code 1 -P assets/blender/cellar.py -- [boiler coal-bin ...]
```

`cellar.py` and `attic_furniture.py` hold one function per piece, to the boxes in [HOUSE.md](../HOUSE.md). `house_kit.py` is what they are modelled with: grids, turned and swept shapes, boards and bars with worn edges, in metres with z up. Each function runs twice, for LOD0 and LOD1; `m.pick(high, low)` chooses. `npm test` measures every vertex against the collision boxes.

### Room shells

```sh
blender -b --factory-startup --python-exit-code 1 -P assets/blender/boiler_room.py -- [walls-boiler ...]
npm --prefix assets run house -- room/walls-boiler room/floor-boiler
```

`shell.py` turns the collision boxes of a shell piece (`walls-*`, `floor-*`, stairs, chutes, railings) into its visible faces and bakes its light; its header explains the frame. A room script such as `boiler_room.py` or `vault.py` only dresses the faces:

- `piece.of("wall", "reveal", "head", "sill", "floor", "ceiling")` lists them. A wall knows its `doors()` and `holes()`; `box`, `name` (`"+x"` faces east) and `at` tell which one it is.
- `paint(rect, material, tint, h)` covers a rectangle; `None` is the whole face. Later paint lies on top. `h` lifts or sinks it: collision allows 1 cm out of a box, and as much into it as the box is thick. `frame()` surrounds an opening, `rim()` follows the edge of a ceiling, `tiles()` lays stones or boards.
- `piece.extra` is a `kit.Mesh` for anything that is not part of a face. It gets the same lightmap.
- `piece.wear(points, normals)` darkens the colour, for damp and soot.
- `Slope(x0, x1, low, high)` is the underside of a roof and is painted like any face; append it to `piece.surfaces` in place of the boxes it hides (`attic.py`).
- `Room(mood, lights)` sets the light. A light with `sun` and `through` falls through windows and leaves patches of sun. `mood` scales the ambient light of the whole room and `lights` add glow, for a fire or a lamp. Furniture and neighbouring rooms cast shade as their collision boxes. The bake never goes below 0.35, so no corner hides a mouse.

`ground_rooms.py` builds the flat's rooms in the house: living room, kitchen and hall. Its `Wall` cuts a wall in tiles that share one chart, because every edge of a rectangle divides the whole surface it is painted on: without the cuts the walls had twice as many triangles. Its materials `tile`, `rug` and `plaster` are the flat's. `rug` is one whole rug, not a repeating cloth; `Rug` fits it to a size.
The closed ways (`cellar-shut`, lids, locked doors) stand only in some variants; `room.piece()` finds them too.

A shell has one level of detail. List it in `manifest.json` with its `lightmap`.

## The cat and the mouse

[characters.py](characters.py) sculpts both, [performance.py](performance.py) moves them; the commands are in [the assets README](../README.md).

- `sculpt.py`: a body is a distance field of balls, boxes and tubes that melt into each other. It becomes a mesh, is thinned to its share of triangles, unwrapped, and gets its fine shape back as a normal map. Units are those of the rig: 1 mm for the cat, 0.36 mm for the mouse; +y up, the face to −z, bones with the suffix `1` on its right.
- `characters.py`: the parts and their paint. A paint is a function of the point on the surface, so stripes and stitches follow the shape and not the map. Small pieces such as whiskers and fringes have their own meshes. `labels` and `seams` say where a piece is cut for the map.
- `skin.py`: both detail levels, the three maps with occlusion measured against all pieces together, and the file. Two materials: `coat`, and `player`, which is near white and takes the player's colour. The clips lie last in the file, so `performance.py` replaces them without a new bake.
- `motion.py`: curves, two-bone limbs that reach for a point, and springs. Ears, tail, cap, scarf and the bag of the net are not keyed: springs drag them after the body, twice round a loop so that it closes.
- `performance.py`: the clips. A foot on the ground moves back at exactly the speed the game moves the body forward. Tests measure that (`assets/motion.test.mjs`), where the net comes down (`test/client/cat-net.test.ts`) and the paws under the cheese (`test/client/characters.test.ts`). The moments of the catch (150 and 400 ms) belong to the game.
