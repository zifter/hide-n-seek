# The first view of a round

## Why
Every mouse began a round looking north, whatever stood behind it. With a wall there the camera was pushed into
the mouse, which was then not drawn: for the first seconds the player saw a wall and the floor. In the house
this was so at one start place in five (the vault beside the stone stairs, the kitchen, the garden, the library).

## What changes
- Every start place of a mouse says where the mouse looks: out into the room, with room for the camera behind.
- Nine of the 42 places in the house move by 0.2 to 0.8 m, because no direction there was good in every layout.
- The cat's start places stay: each looks 6 to 8 m along a room.

## Impact
- Spec: game-map (spawn points). Code: the map data, the start of a round in `src/worker/engine.ts` and in the client session.
  No change to messages or rules.
