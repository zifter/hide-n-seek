- [x] 1 Measure what counts as a hit and compare it with the picture. Verify: the table in the proposal.
- [x] 2 One rule for both nets, on the server. Verify: `test/shared/rules.test.ts` (distance, angle, height, furniture, walls, disguise),
  `test/engine/net-gun.test.ts`.
- [x] 3 The look when the hoop is down, and the mice the cat had on its screen. Verify: `test/engine/net-aim.test.ts` (running mouse, delay,
  late and made-up messages).
- [x] 4 The hoop comes down where the server judges, and a miss shows. Verify: played as the cat at desktop and phone size with 100 ms of delay.
- [x] 5 Bots aim, and every hiding spot can still be reached. Verify: `test/shared/house.test.ts`, `test/engine/bots-balance.test.ts`, numbers in the PR.
- [x] 6 Infection balance. Verify: numbers in the PR.
- [x] 7 From the review: a press that is held up does not move the swing; any part that shows under the net counts, be it narrow; a slow
  frame does not make a mouse notice the flying net late. Verify: `test/engine/net-aim.test.ts`, `test/shared/rules.test.ts`,
  `test/shared/house.test.ts`, `test/client/net-gun.test.ts`.
- [x] 8 The Easy cat catches as many mice as before now that narrow parts count (it aims less well and swings a little later).
  Verify: `test/engine/bots-balance.test.ts`, numbers in the PR.
- [x] 9 The swing of another cat, its sound and the gun in its paw show on the first frame after the message, not on the delayed
  clock of its body. Verify: `test/client/session.test.ts` (16 and 50 ms a frame), `test/client/net-gun.test.ts`,
  `test/client/cat-net.test.ts` (the hoop has moved on that frame at 20 a second, and does not jerk at 60).
