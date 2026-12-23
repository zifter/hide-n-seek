# Echolocation: the cat calls, and for a moment sees who is around

## Why
The cat walks from hiding place to hiding place and has nothing of its own but the net. An echo gives it a moment to look
forward to and the mice a fright they can answer (owner decision of 2026-12-23).

## Changed from the owner's numbers
The first numbers (12 m, ready at once) raised the cat's catches by 12 to 14 points on Normal. These changes bring that to 4 to 6:
- **10 m instead of 12 m.** Still several rooms, or a floor up and down.
- **The first call comes 30 s after the search has started.** The rest of 30 s stays as it was. A longer rest alone hardly helped.
- **Bots use it more plainly.** The cat bot goes to the nearest find only and seldom swings at objects in a spot; mice that were
  shown mostly run. This is about half of the difference, so a person who plays the echo well gains more than the bots do.

## What changes
- **Echo.** During seeking the cat can call once in 30 s, the first time after 30 s, for no coins: R, or a touch button. A wave of light spreads
  from it to 10 m, through walls and floors.
- **What the cat sees.** Every living mouse the wave reaches shows for 1 s as a figure through the walls. A mouse in disguise
  shows only as a blurred spot 2 m wide, with its middle moved at random, so the cat still has to find the object.
- **What the mice notice.** They hear the call, louder the closer the cat is, and see the wave coming. A mouse it went over is told
  how it was seen: as itself, or as a blurred spot.
- It is the same in the dark.
- **The popper** stays the exact tool that costs coins: it shows mice in disguise too, where they really are. That was so already;
  now a test holds it.
- **Bots** call and hear the echo by the same rules. A cat bot goes to what it was shown, a spot included, never to the true place.

All numbers are in `ECHO` and `BOT_ECHO` (`src/shared/constants.ts`). They are starting values, tuned with bot rounds.

## Out of scope
- The shop and its prices, the light rules, scoring.
- Showing mice to anybody but the cat.
- The finale of a round: it is a change of its own.

## Impact
- New spec `echolocation`; changes to `bot-players` and `realtime-sync`.
- New messages `echo` and `echoed`; protocol version 12, so open pages load the new version.
- Everything is behind `ECHO_ON` in `src/shared/echo-switch.ts`. `DEV_ECHO=off npm run dev` plays without it.
