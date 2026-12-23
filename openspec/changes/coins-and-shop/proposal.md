# Coins and the shop on the current game

## Why
The rules of the room economy were approved with the first version and are in `openspec/specs/room-economy`. The game was
rebuilt since then without it. Points now only rank players; with coins a round also pays for something in the next one
(owner decision of 2026-12-23).

## What changes
Everything in `room-economy` is built as written there: score and wallet, participation coins, the shop between rounds and
in the cat's hiding phase, the spare mask, the mousetrap and the popper. The screens reuse the approved interface v3.

### Rules that could not stay exactly as written
1. **Leader price.** The rule waits until *every* player has been the cat equally often. Bots that never seek would keep it
   from ever working, and in a room where the cat is fixed it has no meaning. So only players who take turns as the cat
   count, and a room with a fixed cat has no leader.
2. **Pause alone with bots.** It stays as short as it is. It waits only while the player has the shop open, and ends at most
   30 s after the round did. With friends the results screen stays as it is.
3. **Evening rounds.** The cat's client is not told of a trap, a caught foot or a mouse near a popper where the dark hides
   them from it. A popper therefore shows no mouse in a dark room beyond the lantern.
4. **Storeys.** The 2 m around a mouse hole and the reach of a trap count on one storey. A trap needs a free place on the
   floor, else it stays in the cat's hands.

## Out of scope
- Prices, limits, points and round lengths.
- Pranks of ghosts (their own change). A ghost that snaps a trap comes with the mousetrap part once pranks are in.
- Awards after a round.

## Impact
- Changes to `room-economy` and `bot-players`.
- New messages; the protocol version goes up with the last part, so that open pages reload.
- Everything is behind `ECONOMY_ON` in `src/shared/economy-switch.ts` until all parts are in. `DEV_SHOP=1 npm run dev` plays
  with it before that.
