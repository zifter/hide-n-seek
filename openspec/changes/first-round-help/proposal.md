# Proposal: Help in the first rounds

## Why

A new player learns nothing from the game. In the first solo round the role card never showed: the
room's broadcast reaches the client before the welcome that says which player it is. The card had no
controls and stayed 1.6 s at most, gone at the first key. The rules in pause listed keys but no goal and
not how to look around. A phone got no help at all, and on a phone held sideways the Start button of the
solo sheet was below the edge of the screen.

## What Changes

- The role card shows in the first solo round too, with the **goal and the controls of this device**. In the
  first three rounds on a device it stays up to 5 s, and at least 1.6 s whatever is pressed.
- In those rounds the line under the timer says **what to do**: where to hide, to sit still when the cat is
  near, where to look.
- **Rules** in pause: the goal, one piece of advice for the role, and every control, looking around included.
- The solo sheet fits a phone held sideways with its Start button.
- Small leftovers of earlier reviews: pause keeps the open page through a role or language change;
  the caught player reads "You're in the net" once instead of "you is in the net"; a restricted spectator gets
  no notice of catches; a left session frees the touch layer; after a server restart an empty room's
  expiry counts from the restart.

## Impact

`src/client/ui/` (controls, newcomer, moments, pause, view, solo sheet styles), `session.ts`, one line in
`RoomEngine.restore`. No protocol change.
