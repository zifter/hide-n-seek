## Why

A round opens only a part of the house. The mouse holes and floor holes that are shut still show plain coloured boxes, so the ground floor cannot go live.

## What Changes

- `hole-locked`: boards in a mouse hole and two more nailed across, alike from both sides, like the locked doors.
- Four lids for the holes in floors and ceilings: `lid-pantry`, `lid-shaft`, `lid-cellar`, `lid-attic`. The last two lie behind shut stairs in every round so far, so they are plain.

Together 0.5 MB.

## Capabilities

### Modified Capabilities

- `game-assets` adds what shuts the small ways of the house.

## Impact

`public/assets`, `assets/blender`, `design/assets`, `test/client/house-art.test.ts`. No change to collision, protocol or client code.
