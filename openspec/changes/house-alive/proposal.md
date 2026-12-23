## Why

The owner played the house and found that it does not look alive, and an independent critic agreed. The rooms are well built and nearly empty: nothing shows that somebody was here a minute ago.

## What Changes

- Each room of the house tells one story of what somebody was just doing, seen from its door, with a landmark on a wall or overhead and something at the eye level of a mouse.
- The new things are models without collision, one per room (`house/life-<room>`), placed by the map for every open room: on walls, overhead, inside or on top of furniture nobody climbs, or flat on the floor.
- Furniture may change its looks inside its own collision boxes.

The game plays the same: no new collision, no change to routes, jumps, hiding places or mouse holes, and nothing that looks like something a mouse can turn into.

## Capabilities

### Modified Capabilities

- `game-assets` adds the things that nobody can touch and their budget.

## Impact

`src/shared/maps/house-dressing.ts`, `src/shared/maps/house.ts`, `public/assets/life`, `assets/blender`, `assets/budgets.json`, `scripts/check-assets.mjs`, `test/client/house-dressing.test.ts`. No change to the protocol, and no traffic during a round.
