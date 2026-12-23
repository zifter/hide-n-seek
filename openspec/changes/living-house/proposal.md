# Proposal: The house lives by itself

## Why

The owner played the house and said that it does not look alive, and a critic agreed: when a player stands still,
nothing in the rooms moves, nothing is heard, and behind the windows are stripes of colour.

## What Changes

Three small parts, one pull request each. The artists furnish the rooms at the same time in changes of their own.

- Movement: the pendulum, wheels and hands of the tall clock, the wall clock, flames and embers in the stove, curtains,
  lamps on cords, the lemon tree and the ivy, the globe, the bunting, pans on their rail, a gleam on the mirror and the
  bath, light on the bathroom ceiling, stars in the bedroom.
- Sound: a quiet background for each room, made on the device.
- Outside the windows: one yard seen from all sides, with a sky whose clouds move.

## Impact

Spec: game-rendering (three new requirements). `src/client/scene/` and `src/client/ui/feedback.ts`; the window drawings in
`assets/blender/`. No change to rules, collision, hiding places, messages or the objects a mouse can turn into.
