# Proposal: The bot cat keeps moving

## Why

In simulated rounds the bot cat stands still 40 to 47% of the time, almost always looking around at a
hiding spot, and often at two neighbouring spots in a row: up to six seconds on one place. That looks
like waiting, not like searching. On Hard it also finds nearly every mouse that hides and disguises, so
the disguise hardly helps.

## What Changes

- The cat stops at a hiding spot only for a moment (0.8 to 1.2 s by difficulty) and looks to both sides as it
  walks on.
- A spot that was in its view beside the one it looked at needs no stop of its own, and it does not look at
  a second one from the place it has just stood at.
- It searches a little faster. Easy and Hard react and aim slightly better, so that a mouse that hides and
  disguises is caught about 40% (Easy), 50-55% (Normal) and 75-80% (Hard) of the time.
- The numbers stay in `BOT_LEVEL` and `BOT_TUNING`; none of them depends on a map.

## Out of scope

What the cat notices in objects, and how it reacts to hopping (OpenSpec `disguised-jump`).

## Impact

`brain.ts` (the search only) and `constants.ts`. No client or protocol change.
