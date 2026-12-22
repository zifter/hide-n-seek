## 1. Layout

- [x] 1.1 House map data with wings, spots, cheese, holes and waypoints. Verify: `test/shared/house.test.ts`.
- [x] 1.2 Walks between waypoints generated with the shared movement. Verify: `npm run house:links` reports no problems.
- [x] 1.3 No place out of the net's reach. Verify: `scripts/house/check.ts` finds none in any layout.

## 2. Playable

- [x] 2.1 `DEV_MAP` switch for the client and the Worker. Verify: a solo round with bots on `house:S1`; a production
  build has no house in it.
- [x] 2.2 Bot rounds on every layout; layout changed from the results. Verify: the table in design D3.

## 3. Plan

- [x] 3.0 Asset list per area for the artists. Verify: `npm run house:assets` leaves `assets/HOUSE.md` unchanged.
- [x] 3.1 Plan page for the owner, drawn from the map data.
- [ ] 3.2 The owner agrees with the layout and the rotating wings; then art, loading by wing and the live switch as
  their own changes.
