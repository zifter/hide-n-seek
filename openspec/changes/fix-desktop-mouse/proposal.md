# Proposal: Fix the desktop mouse

## Why

Owner report from production on 2026-12-22: "мышка не работает" (the mouse does not work). In a
desktop browser, a click on the game view did nothing. Pointer lock was never requested, so there
was no mouse-look, and the left button never swung the cat's net. The cause: Babylon's scene input,
attached by default when the scene is created, calls `preventDefault()` on every pointerdown on the
canvas. A cancelled pointerdown stops the browser from firing the compatibility `mousedown`, and the
desktop input listened only for `mousedown`.

## What Changes

- **Desktop input** listens for `pointerdown` from a mouse or pen, not `mousedown`. The first press
  asks for pointer lock; with the lock held, the left button is the action. A refused lock request is
  quiet.
- **Scene** detaches Babylon's scene input, which the game never uses (no picking, the camera has no
  inputs), so it cancels nothing.
- **Pause**: the browser itself takes Esc to release pointer lock, and the page may not see the key.
  Losing the lock during a round now opens the pause sheet, as the spec asks for Esc. A lock the
  browser takes back within 300 ms of granting it is ignored. Resume, by the button or Esc, asks for
  the lock again.
- **Tests** for the desktop input with a cancelled pointerdown, locked and unlocked mouse movement,
  the left and right buttons, and touch presses left to the touch controls.

## Impact

`src/client/input/input.ts`, `src/client/scene/stage.ts`, `src/client/game/session.ts`,
`test/client/desktop-input.test.ts`. No protocol, server or touch change.
