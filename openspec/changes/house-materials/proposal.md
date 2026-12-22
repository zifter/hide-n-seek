## Why

The house needs about 60 new models. With its own texture set each costs 300 to 500 KB, which is too much for the download, and small maps lose the cloth weave and wood grain that the owner chose for the furniture.

## What Changes

- Twelve shared tiling materials (wool, linen, canvas, leather, oak, walnut, paint, enamel, brass, copper, iron, stone), 1.4 MB together, loaded only when a model needs them.
- House models hold geometry, tint and occlusion only, and name their materials. `manifest.json` lists the maps.
- A modelling kit for Blender (`assets/blender/kit.py`) and a tool that draws a model in the game's light for the reference images.
- The live armchair is replaced with the version the owner picked: 211 KB in place of 432 KB.
- The two locked doors that shut the parts of the house outside a round.

The loader that binds the materials is a separate change by the rendering worker. This one must be released after it: before that the new models show flat average colours.

## Capabilities

### Modified Capabilities

- `game-assets` adds shared materials.

## Impact

`public/assets`, `assets/`, `scripts/check-assets.mjs`. No change to collision, protocol or client code.
