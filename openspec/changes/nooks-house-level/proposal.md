# Proposal: The house, a complete level

## Why

The game has one flat of three rooms. The owner asked for a complete level design: different places and
passages between them, fun to hide and to search in, for 2 to 10 players.

## What Changes

- **A house of 14 areas on four storeys** grown around the flat, as map data with collision, waypoints,
  hiding spots, cheese places and mouse holes. The flat's furniture is reused; the new
  models come in their own changes.
- **Variants that change every round.** A round opens a connected group of rooms and locks the doors to the rest.
  Every variant is a level of its own with its cat start, mouse starts, two mouse holes and cheese places. The number
  of players sets only how much is open, not which floors; variants come in a random order and none returns before the
  others were played.
- **The live game plays the house.** One word in `src/shared/maps/active.ts` (`LIVE`) puts every round back in the flat.
  `DEV_MAP=house:garden-flat` or `DEV_MAP=flat` keeps a development server on one map.
- **A small first load.** The menu shows the house's living room only; a round's variant loads when it is known.
- **Tools** that generate the walks between waypoints, look for places the net cannot reach, and play bot
  rounds.

Not here: the art, the change of map between rounds and loading by room (nooks-rendering), and changes to bots, cheese and
light (requests to their owners, design D6).

## Impact

`src/shared/maps/` (new house files, optional `seekingMs` on `MapDef`), one line each in `room.ts`,
`engine.ts` and `main.ts`, `vite.config.ts` (build constant, map data in the game's chunk), `scripts/house/`. No new messages; the protocol version goes
up once, so that pages left open from before the house reload.
