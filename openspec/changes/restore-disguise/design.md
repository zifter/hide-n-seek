# Design: restore-disguise

## Decisions

1. **One module of rules** (`src/shared/disguise.ts`) says which object is nearest, its box, where the tail
   sticks out and when it wobbles. The server, the client's prediction and the bots all read it.
2. **An object copies its source exactly**: box, yaw and model. Small objects of the map cast no shadow and
   have no baked light of their own, so a clone with a slight tint looks the same beside the real one.
3. **The body stays a mouse for walls**, as the spec says: a disguised mouse moves only where the mouse
   fits, and other objects are obstacles for its box. Returning therefore always works.
4. **The server keeps the time.** Expiry and new charges are applied before a swing of the same moment and on
   restart. The player's own state goes only to that player (`mask` message); everyone else gets the object
   in the snapshots, and the cat gets nothing that a real object would not have.
5. **The wobble is not sent.** Clients and the bot cat compute it from the seed of the disguise in shared
   150 ms windows.
6. **Bots** get real objects and disguised mice in one list with the same fields. The chances to notice and
   how close the cat may come are per difficulty, in `BOT_LEVEL`.

## Balance

60 simulated solo rounds per level with seven bots, share of bot mice caught, without and with disguises:
easy 33% and 31%, normal 62% and 54%, hard 98% and 92%.
The hard cat catches everyone in 47 and 37 of the 60 rounds, the normal one in 4 and 0.

## Risks

- A change of shape is saved at once, one storage write each. A round of nine bots makes about 40 changes.
- The new objects also stand on the floor of narrow places; the map test walks all routes with them.
