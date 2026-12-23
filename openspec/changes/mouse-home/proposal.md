## Why

The hole where mice bring the cheese has no model, only a marker that a carrier sees. The game is named after it.

## What Changes

- `house/mouse-home`: a tiny house front on the wall with a gable roof, a cheese sign, a half-open door with a lit room behind it, two lanterns and a doormat. It glows a little into the room.
- The map puts one at each mouse hole of every variant of the house, on the wall nearest to the hole.
- The living room's hole moves 5 cm away from the doorway, so that the front fits between the door and the TV stand.

The model is 0.1 MB.

## Capabilities

### Modified Capabilities

- `game-assets` adds the home of the mice.

## Impact

`src/shared/maps/house.ts`, `src/client/scene/area-light.ts`, `public/assets`, `assets/`, `scripts/house/assets.ts`, `test/client/house-art.test.ts`. No change to collision or protocol. The flat stays as it is.
