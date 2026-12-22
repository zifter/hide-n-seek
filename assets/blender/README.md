# Armchair

From the repository root with Blender 5.3.1 and libwebp available, run

```sh
blender -b --factory-startup --python-exit-code 1 -P assets/blender/armchair.py
cd assets
npm run apartment -- armchair
```

The Python source writes the armchair under `public/assets/furniture`, reimports the GLB and renders the three PNGs in `~/nooks-media/blender`. The workbench reads the Blender output for the reference images. With `-- --preview` Blender renders smaller images to the temporary directory. CPU Cycles is the default.

The seat and backrest have custom rounded grids. The welts follow their nearest surface points. The packed base and ORM islands share the first UV set. A second UV set repeats the yarn normal at cloth scale. A deterministic hemisphere sampler traces 96 rays per vertex against the high-detail mesh for local occlusion. All materials are original. No external images or HDRIs are used.
