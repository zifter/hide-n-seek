# Room settings and the pause between rounds

## Why
The results stay for 6 s in a room where friends play with bots. That is too short to read them and the plan of the hiding places.
Alone with bots the owner wants only a couple of seconds, so one number does not fit both. And the host could choose the mode, the
bots and who seeks, but nothing about the round itself (owner decision, 2026-12-24: work out how to do it best, settings are fine).

## What changes
1. **The pause ends when people are ready.** Everybody gets a "Next" button on the results with the number of people who are ready
   (2/3). When everybody who is connected has pressed it, the next round starts at once. Bots and people who dropped out never count.
2. **One timer for the rest.** Alone with bots it stays at 6 s. With two or more people it is 15 s, now also in a room without bots,
   where the round used to wait for the host.
3. **The rules of the round are settings.** The host chooses them in the lobby and between rounds, a solo player on the practice
   screen: seeking time (short, normal, long), pause (auto, 5, 15, 30 s), light (usual, always day, always evening), and the echo, the
   cage and the shop on or off. The defaults are the game as it was, and one button goes back to them.
4. **One place.** The mode, the bots, who seeks and the rules of the round are together. Everybody in the room sees the values, only
   the host changes them. The device of the host remembers the mode and the rules for the next room.

Rules added while building, because the ones above leave them open:
5. The host no longer starts the next round for the others. "To lobby" stays with the host.
6. A pause that is running can get longer (a friend joins, the host chooses a longer one) but never shorter.
7. With nobody to play with there is no timer, and "Next" is off with the reason. The timer starts when a round becomes possible.
8. Alone with bots the open settings keep the next round waiting for 30 s at most, as the shop and the hiding places do.
9. Without the shop nobody earns coins. What was paid for the next round comes back, and the wallets stay for when it is on again.
10. In Infection the cage setting is shown as unavailable: that mode has no cage. All others count there too.

## Out of scope
More settings, settings for single players, changes during a round.

## Impact
- New capability `room-settings`; changes in `round-lifecycle`, `game-rooms`, `solo-play` and `game-ui`.
- Protocol version 19: the message `next`, `rules` in the settings, `next` at a player on the results.
- With the defaults Hide and seek and Infection play exactly as before. Only the length of the pause is different.
