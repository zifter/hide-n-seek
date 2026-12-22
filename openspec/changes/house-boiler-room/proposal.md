## Why

The boiler room of the house is playable but made of plain boxes. It needs the look the owner chose for the furniture, its own light and landmark, and shapes that tell a mouse at a glance where it can go.

## What Changes

- Ten models: the burning boiler, coal bin, crate, copper pipe, laundry heap, two sheets on a line, workbench, wood pile and jam shelves, 1.2 MB together, within the frozen collision boxes.
- A thirteenth shared material, brick, for the boiler room and cellar walls that follow.
- House models may hold one emissive map, for the fire. The asset check allows nothing else.

The walls, floor and stairs keep their placeholders until the level design freezes them; they are a later change.

## Capabilities

### Modified Capabilities

- `game-assets` adds the boiler room and glowing parts.

## Impact

`public/assets`, `assets/`, `scripts/check-assets.mjs`. No change to collision, protocol or client code. The live flat does not load any of these files.
