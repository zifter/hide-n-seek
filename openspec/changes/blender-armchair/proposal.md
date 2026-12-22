# Proposal: Blender armchair, a comparison piece

## Why

The living-room armchair reads as stacked boxes. The owner wants to see how good a Blender-made piece
can look within the same budgets, and will pick between two independent versions by picture.

## What Changes

- A headless Blender script that models, bakes and exports the armchair, a studio render script, and
  the exported GLB, all under `assets/blender/`.
- The piece keeps the collision boxes, origin and facing of `flat/armchair`, and the furniture budget
  (6k / 1.5k triangles, 700 KB, 1024 px maps).

Out of scope: replacing the armchair in the game, other furniture, the collision boxes, and the
download caps. If this version is picked, a later change places it and settles the 6 MB GLB cap
(numbers in `assets/blender/README.md`).

## Impact

- New files in `assets/blender/` only. Nothing the game loads changes.
