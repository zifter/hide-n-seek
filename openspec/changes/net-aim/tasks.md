- [x] 1 Measure what counts as a hit and compare it with the picture. Verify: the table in the proposal.
- [x] 2 One rule for both nets, on the server. Verify: `test/shared/rules.test.ts` (distance, angle, height, furniture, walls, disguise),
  `test/engine/net-gun.test.ts`.
- [x] 3 The look when the hoop is down, and the mice the cat had on its screen. Verify: `test/engine/net-aim.test.ts` (running mouse, delay,
  late and made-up messages).
- [x] 4 The hoop comes down where the server judges, and a miss shows. Verify: played as the cat at desktop and phone size with 100 ms of delay.
- [x] 5 Bots aim, and every hiding spot can still be reached. Verify: `test/shared/house.test.ts`, `test/engine/bots-balance.test.ts`, numbers in the PR.
- [x] 6 Infection balance. Verify: numbers in the PR.
