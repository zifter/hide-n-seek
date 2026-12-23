# Proposal: The bot cat sees a mouse that sits still in the open

## Why
A Hard bot cat went past a mouse that stood in the open for a whole round. In simulated rounds (18 variants, first round, by day, a
person's mouse that stands still in the open) the cat passed such a mouse within 2 m, with a free line between them, and ignored it
in 55% (easy), 34% (normal) and 24% (hard) of the passes. Often it walked right over it. There were two reasons:
- The cat's head goes from side to side as it walks. Each time the mouse left its view, what it had seen of it began again at zero.
- The cat looks level. From 0.9 m on a mouse on the floor is below its view.

## What Changes
- What the cat has seen of a still mouse in plain view within 4 m counts on for 2 s after a glance away. The time away does not count.
- It looks down at a mouse within 0.7 m before its feet.
- An easy cat looks around for 1130 ms instead of 1200 ms, so that it still stands less than a third of the time.

A half-hidden mouse, one farther away, one behind the cat and one in disguise are noticed as before.

## Impact
`perceive.ts` (`Sight`, `pointsOnScreen`), `driver.ts`, `BOT_TUNING` and one number of `BOT_LEVEL`. No client or protocol change.
Main against this change, 432 rounds with a mouse at its start place, 432 with one elsewhere on the open floor, and 948 bot mice a level:

| | easy | normal | hard |
|---|---|---|---|
| still mouse at the start place caught | 62% → 74% | 85% → 90% | 91% → 95% |
| still mouse elsewhere in the open caught | 79% → 84% | 89% → 93% | 94% → 96% |
| passes within 2 m that the cat ignored | 769 of 1398 → 539 of 1252 | 405 of 1186 → 252 of 1072 | 267 of 1104 → 180 of 1029 |
| bot mice caught | 44% → 44% | 59% → 64% | 70% → 71% |

In the passes that are left the cat looked another way, or had the mouse in view for a shorter time than it needs.
