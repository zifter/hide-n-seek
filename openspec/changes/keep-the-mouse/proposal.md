# Proposal: The game takes the mouse back by itself

## Why

The owner reports that the mouse does not work on the live site. No details are known, so the ways it
can stop were tried one by one. Moving the mouse does nothing while the browser does not hold the
pointer for the game, and the game often waited for a press that nothing in the picture asks for:

- a mouse player had to click again in every round, because the results let go of the pointer;
- the cat had no pointer at Go when its last press was more than 5 s old;
- Resume within about a second after Esc was refused by Chrome, and nobody asked again;
- one finger on a computer with a touch screen brought the touch controls until the next reload. They
  lie over the game view, so no press of the mouse reached it any more.

A key held while a shop button had the focus was also lost, so a cat ready to run stood still at Go.

## What Changes

- The game asks for the pointer when a round begins (a mouse) and at Go (the cat), without a press where
  the browser allows it. Any key of the game asks as well, since a key is a gesture to the browser.
- After a refusal it asks once more by itself, when Chrome's pause after Esc is over.
- A refusal of a request the game made by itself no longer turns the hint to "hold and drag".
- The first press of a mouse ends touch mode and takes the pointer. `?touch=1` keeps the touch controls.
- On a focused button only Space and Enter belong to the button.

## Out of scope

How the view turns by dragging where a browser always refuses the lock, the look of the hint, and the
pause rules of `fix-desktop-mouse`.

## Impact

`src/client/input/input.ts`, `src/client/game/session.ts`, `src/client/app.ts`, `src/client/main.ts`,
`src/client/settings.ts` and tests. No protocol or server change.
