## 1. Layout

- [x] 1.1 House map data with rooms that open in any connected group, spots, cheese, holes and waypoints. Verify: `test/shared/house.test.ts`.
- [x] 1.2 Walks between waypoints generated with the shared movement. Verify: `npm run house:links` reports no problems.
- [x] 1.3 No place out of the net's reach. Verify: `scripts/house/check.ts` finds none in any variant.

## 2. Playable

- [x] 2.1 `DEV_MAP` switch for the client and the Worker. Verify: a solo round with bots on `house:garden-flat`; a production
  build has no house in it.
- [x] 2.2 Bot rounds on every variant at 2, 4 and 6 players; variants changed or dropped from the results. Verify: the table in design D3.

- [x] 2.3 The choice of the variant for a round. Verify: tests of `nextHouse` (every variant once before any returns, none
  twice in a row, none without its art).

## 3. Plan

- [x] 3.0 Asset list per area for the artists. Verify: `npm run house:assets` leaves `assets/HOUSE.md` unchanged.
- [x] 3.1 Plan page for the owner, drawn from the map data.
- [x] 3.2 The owner agrees with the layout, and wants different rooms open every round, for small groups first.
- [x] 3.3 Art, loading by room and the change of map between rounds as their own changes.

## 4. Live

- [x] 4.1 All rooms in `HOUSE_READY`, and the switch `LIVE`. Verify: tests of `choose`; practice rounds in a row on the
  production build.
- [x] 4.2 Every variant looked at on the production build from every waypoint at the height of a mouse and of the cat: no plain
  blocks, holes or flickering surfaces, and every shut way has its door, board or lid.
- [x] 4.3 The menu loads the living room only. Verify: the bytes loaded on a first visit to the production build.
