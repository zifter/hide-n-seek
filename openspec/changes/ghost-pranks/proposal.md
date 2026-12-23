# Ghost pranks in the house

## Why
A caught mouse flies around and watches. The approved rules give it something to do: small pranks on real objects, which
hint or mislead without naming anybody. The owner said on 2026-12-23 to build them. This change brings them to the current
game, with its house of 18 variants and its evening rounds.

## What changes
- A ghost has a prank control: E, the left mouse button, a touch button. The server picks one of the objects within 2 m at random.
- A mug, slipper, cactus, book or jar wobbles, or falls over and stands up again 20 s later.
- In an evening round the lamps of a lit room dim once and come back.
- 10 s for each ghost, 3 s for the room, as approved.
- Everybody shares the states, whoever joins or reconnects too.
- Ghost bots prank now and then, and the cat bot may look into what it saw.

## Where the approved rules changed
1. **No doors.** No door of the house moves: rooms are joined by open doorways, and closed ones are nailed up. Pranks on doors
   are left out until there is a door that can move.
2. **Lamps only in the evening, and only where they are lit.** By day the lamps are off, so there is nothing to see. All lamps
   of a room are one object, because the light belongs to the room.
3. **A lamp dims once, softly, instead of flickering** (owner decision with the evening rounds).
4. **An object falls only where there is room for it.** Elsewhere it wobbles, so nothing falls through a wall or off a shelf.
5. **In a dark room the cat learns of a prank only within its lantern's light**, like everything else there.
6. **Pranks are not counted for awards**, because the game has no awards now.
7. **A wobble after a prank is the wobble of a disguise**: the same short twitch of 150 ms. A longer one would tell the cat that
   this object is real and the one beside it a mouse.

## Out of scope
- Mousetraps as targets: they come with the shop (`room-economy`).
- Sound: the approved rules have none for pranks.

## Impact
- Changes to `ghost-spectators`, `bot-players` and `game-map`.
- New messages `prank` and `pranks`; protocol version 10 when it is switched on.
- Everything is behind `PRANKS` in `src/shared/pranks-switch.ts` until all parts are in. `DEV_PRANKS=on npm run dev` plays with it.
