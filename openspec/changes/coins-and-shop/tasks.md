## 1. Coins, behind the switch
- [x] 1.1 Wallet, credit with the cap, participation coins, `purse` message, `ECONOMY_ON` and `DEV_SHOP`.
  Verify: `test/engine/economy.test.ts`.
- [x] 1.2 Coins in the results and in the HUD, the leader in the scoreboard. Verify: client tests, pictures on both sizes.

## 2. Shop and spare mask
- [ ] 2.1 Buying, reservations, refunds, limits, leader price. Verify: engine tests of every scenario.
- [ ] 2.2 The shop in the results and in the cat's hiding phase; the pause alone with bots waits for it. Verify: engine and
  client tests, pictures on both sizes.
- [ ] 2.3 The spare mask: two charges and a cap of two for the round. Verify: engine and client tests.

## 3. Mousetrap and popper
- [ ] 3.1 Placing, holding, throwing, popping, the dark, storeys. Verify: engine tests, every variant has places for a trap.
- [ ] 3.2 Controls on keyboard, mouse and touch, models, sounds, marks. Verify: client tests, pictures.
- [ ] 3.3 A ghost's prank can snap a trap, once per ghost and round. Verify: engine test.

## 4. Bots
- [ ] 4.1 Bots buy and use items by the same rules. Verify: bot tests.
- [ ] 4.2 Numbers with and without for small, medium and large. Verify: `scripts/house/sim.ts`, in the PR.

## 5. On
- [ ] 5.1 `ECONOMY_ON` and the protocol version. Verify: played as a mouse and as the cat, on desktop and on a phone-sized screen.
