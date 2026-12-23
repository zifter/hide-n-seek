# Proposal: A bot cat that does not get on goes another way

## Why
In simulated rounds the bot cat now and then went to and fro on 1.5 m for 10 to 90 seconds, or stood in a corner until the round
was over. There were four reasons:
- Its way to a mouse began at the waypoint behind it. It turned back, lost the mouse from view, came again, and so on.
- The mouse was a new one to it each time it came into view, so it planned anew and never lost patience.
- In a corner no waypoint was in a straight line. It took the nearest one, could not get there, and took the same one again for
  every new goal.
- Some walks of the house led along a wall on which the body slid slowly, or not at all from 10 cm beside the waypoint.

## What Changes
- A way does not begin with a waypoint the cat has already passed, and stays the same while the mouse it leads to does.
- From a corner, or from a passage that ends at a closed door, the cat takes a waypoint it really gets to. The passage behind the
  landing's plant has waypoints now.
- `scripts/house/links.ts` keeps only walks that no body scrapes along, also from beside the waypoint.
- Whatever the reason: when the cat has been trying to get on for 4 s and is still within 1.7 m, it gives up its goal, does not
  begin its next way with the same waypoint until it has got away, and searches elsewhere.

## Impact
`brain.ts` (the cat), `nav.ts`, the generated `house-links.ts`. Bot mice use the same walks. No client or protocol change.
