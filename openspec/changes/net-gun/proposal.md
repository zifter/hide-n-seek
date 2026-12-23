# The net gun: the cat shoots a net that holds a mouse

## Why
A cat that sees a mouse run has nothing but its legs. A net gun gives it one or two exciting shots in a round, and the mouse
something to dodge (owner decision of 2026-12-23, together with the cage, which helps the mice).

## What changes
Approved by the owner:
- The shop sells the cat a net gun with 2 shots for the round. A shot reaches about 8 m. The net flies visibly and can be dodged.
- It does not catch. It holds the mouse for 3 s, and the cat has to run up and use the hand net.

Details the owner has not seen yet:
1. **Price.** 6 coins, one gun for a round, inside the 10 coins the cat may spend. The leader pays 9.
2. **Flight.** The net flies straight, at 10 m/s, from the cat's eyes to where it looks. It ends at the first thing in its way:
   a wall, furniture, the floor. It is 70 cm wide. From 5 m on a mouse has half a second to step aside.
3. **One mouse.** The first mouse it touches is held where it is; one in the air comes down first. A mask comes off, as in a
   mousetrap. Cheese stays in its paws, but taking a piece is cut short.
4. **No chain.** A net flies past a mouse that is under a net already, and past one just freed from the cage.
5. **Pause.** One second between the two shots.
6. **Dark.** Where the dark hides the mouse, the cat is not told that it has hit: the net seems to fly on. The same holds for
   somebody who watches and may not see mice.
7. **Bots** buy, shoot and step aside by the same rules. Harder cats aim better and ahead of a running mouse, harder mice dodge
   more often. A bot in disguise does not dodge.

All numbers are in `NET_GUN`, `ECONOMY.items.netgun` and `BOT_GUN` (`src/shared/constants.ts`). They are starting values, tuned
with bot rounds.

## Out of scope
- The cage: a change of its own.
- Other prices and items.

## Impact
- Changes to `room-economy` and `bot-players`.
- New item `netgun`, new events `fired` and `netted`, `nets` in the items a client is told of. The protocol version goes up with
  the part players see, so that open pages reload.
- Everything is behind `NET_GUN_ON` in `src/shared/net-gun-switch.ts`, off until the cage is in too. `DEV_NETGUN=on npm run dev`
  plays with it.
