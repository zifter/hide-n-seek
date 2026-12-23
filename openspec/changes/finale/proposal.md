# Finale: the last seconds of a round get hot

## Why
Most rounds end quietly: the mice left over sit still and wait for the clock. The last stretch should be the best one, for the cat
and for the mice (owner decision of 2026-12-23).

## Added to the owner's rule
- **Music.** The game has no music to make faster. So the finale brings its own: a quiet plucked figure that speeds up to the end.

## What changes
- **When.** The last 30 s of seeking, or 20 s where seeking is shorter than two minutes.
- **The cat** runs 15% faster.
- **Cheese** delivered in the finale gives double coins, to the mouse that brings it and to its friends. The points stay the same.
- **Everybody is told:** a short notice, a call of three notes, a golden timer and a line under it that says what is different.
- **The results** say how many coins the finale has brought.
- **Bots** play it by the same rules, and differ by level.

All numbers are in `FINALE` and `BOT_FINALE` (`src/shared/constants.ts`). They are starting values.

## Out of scope
- Points, catches and the end of a round. Music in the rest of a round.

## Impact
- New spec `finale`; changes to `bot-players` and `room-economy`.
- The room view has `finaleAt`, the purse `finale`. Protocol version 13: an old page would move its cat at the old speed.
- Everything is behind `FINALE_ON` in `src/shared/finale-switch.ts`. `DEV_FINALE=off npm run dev` plays without it.
