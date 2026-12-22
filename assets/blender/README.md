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

The second UV set maps the floor to its plan and the walls to eight separate elevation charts. Trim and artwork deliberately sample the ambient field of their supporting wall. Each chart has at least 12 pixels of edge extension. The two 1024² ambient images use WebP quality 92, with sRGB encoding applied to half the multiplier. A hemisphere of 48 cosine-weighted rays samples the room and fixed placement boxes, with a colour return from the hit surfaces. The minimum linear multiplier is 0.38 before encoding. Direct sun and dynamic shadows are excluded. The renderer applies these maps only to ambient light.
