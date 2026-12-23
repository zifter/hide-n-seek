# A ghost never gets lost outside the open rooms

## Why
A caught player flew out of the open rooms of `big-cellar` and saw only the dark background for seconds. A ghost was kept
inside the bounds of the map (playtest-fixes). That is enough for the flat, whose rooms fill its bounds. A house variant
leaves rooms closed, and 18 to 56% of its bounds lie outside every open room in 16 of the 18 variants. In `big-cellar` one
view in ten from there showed nothing at all.

A second, smaller cause: with the eye inside a wall between two rooms, only one of them was drawn, and the wall hides
nothing from there.

## What changes
- Each house map has its flight space: its open rooms and the walls and floors between two of them, 0.2 m off everything
  else and under the slope of the attic roof. Places that are shut up for good, such as the inside of a solid flight of
  stairs, are not in it, as nothing is drawn there. Client and server keep ghosts in it with the same function.
- A ghost pushed against the edge of that space slides along it. It still flies through walls and floors between open rooms.
- An eye inside a wall sees the rooms on both sides of it, and a ghost on its way through a floor looks from the nearer
  face of that floor. Only the picture: its place does not change.
- The protocol version goes up, as the shared movement changes: open pages load the new version.

## Impact
- Spec: ghost-spectators (Ghost movement). The flat, mice and the cat move as before.

## Numbers
Random ghost views in each of the 18 variants, in the real renderer. Before (250 to 300 a variant), up to 11% of the views
in a variant were over 90% empty background, and up to 65% had some of it (over 1% of the picture). Now (600 a variant) the
emptiest view is 19% background, a strip of floor missing under a wall the ghost is in, with the rooms in view; at most 1%
of the views in a variant have any.
