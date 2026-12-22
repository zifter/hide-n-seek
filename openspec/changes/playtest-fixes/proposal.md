# Proposal: What a play test found

## Why

Whole rounds played in the production build showed three things that spoil them. A mouse that runs when
seeking starts stops dead until its key is pressed again, and on a phone a thumb already on the stick does
nothing. A ghost can sit on the ceiling, the floor or an outer wall, and its camera then looks out of the
house into the dark. The puff of a catch is a few large flat spots that hide the mouse.

## What Changes

- **Start of seeking**: held movement goes on, on keys and on the stick, also for the cat that held it
  before "Go". A click or a jump pressed before is dropped.
- **Ghosts** stay 0.2 m inside the outer shell of the map. Inner walls and furniture stay passable.
- **Catch puff**: small shaded balls that open around the mouse along the floor and fade. The puff of a
  change of shape still covers it.
- **Replay of the own catch**: no key hints and no mask button meanwhile; after the last catch the
  round's timer and counter are gone.

## Impact

`touch.ts`, `effects.ts`, the shared `stepGhost`, one place in `session.ts`. No protocol change and no
downloads.
