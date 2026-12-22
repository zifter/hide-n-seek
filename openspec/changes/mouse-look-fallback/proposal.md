# Proposal: Mouse look without pointer lock

## Why

A browser may refuse pointer lock (`WrongDocumentError` when the window has no real focus, an
embedded view, a click too soon after Esc). The desktop player then gets no mouse look, no net click
and no message. The controls hint also never says that a click is needed to look around.

## What Changes

- While the game view holds no lock, dragging with the left button turns the view. Every press asks
  for the lock again. A lock taken back within 300 ms counts as refused.
- Where the lock was refused before, a click that did not drag is also the action, so the cat can
  swing with the mouse.
- The controls hint starts with "Click to look around with the mouse", or, after a refusal, "Hold the
  mouse button and drag to look around", until the pointer is locked.

## Out of scope

Touch controls, key bindings and the pause rules of `fix-desktop-mouse`.

## Impact

`src/client/input/input.ts`, the HUD hint and its strings, and their tests. No protocol or server
change.
