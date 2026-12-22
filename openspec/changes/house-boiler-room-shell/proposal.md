## Why

The boiler room has its furniture but still stands between plain boxes, evenly lit. The rooms of the house need walls, floors and ceilings that belong together and a light of their own.

## What Changes

- A shell kit for all rooms (`assets/blender/shell.py`): it builds the visible faces from the frozen collision boxes, lets a room script dress them with the shared materials, and bakes the ambient light to a lightmap.
- The shell of the boiler room: brick walls, quarry tiles with a slate hearth, a beamed ceiling, oak door frames, the laundry chute and the stairs to the pantry, 0.43 MB with their lightmaps. The fire glows on the walls and floor around the boiler.
- The house art test and the reference image tool accept shells.

## Capabilities

### Modified Capabilities

- `game-assets` adds room shells.

## Impact

`public/assets`, `assets/`, `test/client/house-art.test.ts`. No change to collision, protocol or client code.
