# Proposal: The house, a complete level (grey-box)

## Why

The game has one flat of three rooms. The owner asked for a complete level design: different places and
passages between them, fun to hide and to search in, for 2 to 10 players.

## What Changes

- **A house of 14 areas on four storeys** grown around the flat, as map data with collision, waypoints,
  hiding spots, cheese places and mouse holes. New furniture is drawn as coloured blocks; the flat's
  furniture is reused.
- **Wings that open by size and take turns.** The living room, kitchen, hall and stair hall are always open.
  A round adds the winter garden, the pantry, the cellar, the upper floor or the attic; shut doors close the
  rest.
- **A development switch.** `DEV_MAP=house:S1` on a development server plays the house. The live game keeps
  the flat, and a production build does not contain the house.
- **Tools** that generate the walks between waypoints, look for places the net cannot reach, and play bot
  rounds.

Not here: the art, loading by wing, choosing the wing from round to round, and changes to bots, cheese and
light (requests to their owners, design D6).

## Impact

`src/shared/maps/` (new house files, optional `seekingMs` on `MapDef`), one line each in `room.ts`,
`engine.ts` and `main.ts`, `vite.config.ts` (build constant), `scripts/house/`. No protocol change.
