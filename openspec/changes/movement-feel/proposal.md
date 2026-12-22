# Proposal: Movement, camera and net feel

## Why

Walking starts and stops from one frame to the next, a jump pressed a moment before landing is lost,
and a player who jumps again right after landing is pulled back by the server, which never heard of the
ground. The mouse's camera jumps when a chair leg passes behind it, and under low furniture the mouse's
own head fills the picture. The cat's net looks like a magnifying glass, and it is down on the screen
later than the server judges the catch.

## What Changes

- **Weight**: a walker reaches full speed in about 0.1 s and stops a little sooner; less grip in the
  air. Speeds do not change.
- **Jump**: pressed up to 0.13 s before landing, it starts on landing. Every landing is uploaded at once.
- **Camera**: keeps free room around itself, comes in quickly and goes out slowly, eases steps, and dips
  a little on a landing (not with reduced motion). A mouse too near to the camera is not drawn.
- **Net**: a hoop with a deep bag of cord; it is down in front of the cat when the server judges the
  catch, opening down, and stays down shaking when it caught something.

## Out of scope

A jump just after walking off an edge (the server's flight check would have to allow it). The cat walks
faster than a mouse (3.4 and 3.0 m/s) while the spec asks for equal speeds: left as it is, for the owner.

## Impact

`local-player.ts`, `camera.ts`, `fp-net.ts`, a few lines of `session.ts` and `walkabout.ts`. No server or
protocol change, no new downloads.
