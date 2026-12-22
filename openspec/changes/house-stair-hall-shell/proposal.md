## Why

The stair hall has its furniture but still stands between plain boxes. It is the middle of the house and the first room most players see, so it needs its walls, stairs and evening light.

## What Changes

- The shell of the stair hall: walnut panelling that climbs with the stairs, striped wallpaper, a coffered ceiling, basket-weave parquet, a red runner on the stairs, a railing with balusters, and the wall that closes the way to the cellar in the rounds without it.
- A second landmark over the stairs: a window of leaded glass like a setting sun, which lights the hall.
- The shell kit also builds the closed ways, which stand only in some variants, and no longer bends the wood grain on soft slopes.
- The posts at the ends of the railing reach down to the gallery, 5 cm thick, where the collision is free. The art test allows it for this piece.

The shell is 1.25 MB with its lightmaps. With the furniture (1.16 MB) the area is 2.4 MB, over the 1.5 MB that `assets/HOUSE.md` aims for: the hall is two storeys high and holds eight large pieces.

## Capabilities

### Modified Capabilities

- `game-assets` adds the shell of the stair hall.

## Impact

`public/assets`, `assets/`, `scripts/house/export.ts`, `test/client/house-art.test.ts`. No change to collision, protocol or client code.
