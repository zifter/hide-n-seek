# Proposal: The bot cat sees a mouse that sits still in the open

## Why
A Hard bot cat went past a mouse that stood in the open for a whole round. In simulated rounds (18 variants, first round, by day, a
person's mouse that stands still in the open) the cat passed such a mouse within 2 m, with a free line between them, and ignored it
in 55% (easy), 34% (normal) and 24% (hard) of the passes. Often it walked right over it. There were two reasons:
- The cat's head goes from side to side as it walks. Each time the mouse left its view, what it had seen of it began again at zero.
- The cat looks level. From 0.9 m on a mouse on the floor is below its view.

## What Changes
- What the cat has seen of a still mouse in plain view within 4 m counts on for 2 s after a glance away, also when
  only a part of the mouse showed at the edge of the frame last. The time away does not count.
- It looks down at a mouse within 0.7 m before its feet.
- An easy cat looks around for 1100 ms instead of 1200 ms, so that it still stands less than a third of the time.

A half-hidden mouse, one farther away, one behind the cat and one in disguise are noticed as before.

## Impact
`perceive.ts` (`Sight`, `pointsOnScreen`), `driver.ts`, `BOT_TUNING` and one number of `BOT_LEVEL`. No client or protocol change.
Main against this change, 432 rounds with a mouse at its start place, 432 with one elsewhere on the open floor, and 948 bot mice a level:

| | easy | normal | hard |
|---|---|---|---|
| still mouse at the start place caught | 62% → 83% | 85% → 92% | 91% → 95% |
| still mouse elsewhere in the open caught | 79% → 90% | 89% → 94% | 94% → 96% |
| passes within 2 m that the cat ignored | 769 of 1398 → 331 of 1102 | 405 of 1186 → 183 of 1019 | 267 of 1104 → 134 of 987 |
| bot mice caught | 43.5% → 46.3% | 58.6% → 63.5% | 69.6% → 70.6% |

In the passes that are left the cat looked another way, or had the mouse in view for a shorter time than it needs.
