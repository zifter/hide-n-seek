# Shorter hiding, clearer finds, and the way to the holes

## Why
Three wishes of the owner after playing: the cat waits too long at the start, what the echo shows is gone before one has looked at it, and
a mouse with cheese does not know where to bring it.

## What changes
- **The cat waits 15 s**, not 30, in every house. The seeking phase keeps its length. Mice walk 3 m/s: from every start of every house at
  least ten hiding spots are less than 10 s away, so no house needs more.
- **What the echo found stays for 3 s and fades**: clear for the first second, then smoothly to nothing, figures and blurred spots and the
  marks at the edge of the screen. As before a find stays where the wave met the mouse; it does not follow it. The room keeps it for the
  same time, from the same constant.
- **The mouse holes light up for whoever carries cheese**: a golden arch at every hole that shows through walls, with the mark that was
  there already standing on it and at the edge of the screen when the hole is out of view. The nearest one, by the way on foot, is
  brighter. Marks move aside for the mouse, the cage and the thumbs. Marks of other cheese are hidden while carrying.
- Fixed on the way: with the camera pressed against the mouse the piece it carries no longer fills the screen.

## Out of scope
- Range and rest of the echo, the popper (still 1 s), the length of seeking, the speed of a carrier.
- How bots play: a bot cat goes to what the echo found as before, bots know the holes already.
- Infection and the room settings, which are changes of their own.

## Impact
- Specs: round-lifecycle, echolocation, cheese-heist.
- Client and constants only. No message changes, so the protocol version stays.
