# Who hid where

## Why
When a round is over nobody learns where the others were. The best stories of a round, a mouse that sat as a mug while the
cat walked past, are lost. The owner approved showing them with the results on 2026-12-23.

## What changes
- With the results everybody can open the hiding places: a plan of each floor where somebody hid, each mouse in its colour
  with a number, its longest places, the object it was there, and one or two lines such as "The cat passed 0.6 m from Anna".
- The server records this in memory while the cat seeks and sends it once, after the round.
- No effect on rules, points or coins.

### Decisions where the idea left room
1. **A hiding place** is where a mouse stays within 0.8 m for at least 4 s while the cat seeks. The time the mice have to
   hide does not count. Coming back to a place adds to its time.
2. **"Without noticing"** means: the cat came within 2 m in the same room of a mouse that had been still for 2 s, went away
   again, did not swing its net there and did not catch it.
3. **Alone with bots** the hiding places and the shop share one wait of at most 30 s after the round.
4. **After a restart** in the middle of a round the record begins anew and says that its beginning is missing. After a restart
   on the results it is left out for whoever connects later.

## Out of scope
- The way of the cat, a replay, awards.

## Impact
- `round-lifecycle` and `game-ui`. One new message from the server; open pages ignore it, so the protocol version stays.
- Off with `HIDING_PLACES = false` in `src/shared/hiding-switch.ts`.
