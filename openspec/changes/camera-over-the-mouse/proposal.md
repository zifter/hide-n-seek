# Camera over the mouse

## Why
With a wall behind it the hider's camera stopped a hand's breadth from the mouse. A mouse was then not
drawn, but its disguise was, and a loose object beside the camera (a mug by the wall) filled the bottom of a
phone screen. Backs to the wall are where mice hide, so this was the view of most of a round.

## What changes
- With little room behind the mouse the camera rises up to 0.6 m over it, as far as there is headroom, and comes
  back down when there is room again. The view direction does not change.
- A disguise is not drawn when it would fill the view, like the mouse itself; the change still plays.

## Impact
- Spec: player-controls (one new requirement). Code: `src/client/scene/camera.ts`, one flag in
  `src/client/scene/disguise.ts`. No change to rules, messages or movement.
