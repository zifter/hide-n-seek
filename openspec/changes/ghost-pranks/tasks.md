## 1. Rules, behind the switch
- [ ] 1.1 Targets, limits, states and their times; messages; what the cat is sent; reset, reconnect, restart.
  Verify: `test/shared/pranks.test.ts` (every variant), `test/engine/pranks.test.ts`.
- [ ] 1.2 Bots: the cat sees pranks and may look, ghost bots prank. Verify: bot tests.
- [ ] 1.3 How objects fall (`topple.ts`, Artist A). Verify: its own tests in every variant.

## 2. The game
- [ ] 2.1 E, left mouse button and touch button with the ring; hints; texts in both languages. Verify: client tests.
- [ ] 2.2 Objects wobble, fall and stand up, lamps dim, the ghost's animation. Verify: client tests, pictures, at most 150 draw
  calls on Low with six players.

## 3. On
- [ ] 3.1 Balance for small, medium and large, day and evening, with and without. Verify: numbers in the PR.
- [ ] 3.2 `PRANKS` on, protocol version 10. Verify: played on desktop and on a phone-sized screen, with pictures.
