## 1. Rules
- [x] 1.1 A place in every house, two ways, no start place beside it. Verify: `test/shared/cage.test.ts`.
- [x] 1.2 In, opening, out, once for each mouse, end of the round, scores, restart, reconnect, who is told what, switch. Verify:
  `test/engine/cage.test.ts`.
- [x] 1.3 The hiding places of a round with mice that come back. Verify: `test/engine/hiding.test.ts`.
- [x] 1.4 Bots rescue, listen and do not guard. Verify: `test/engine/bots-cage.test.ts`, rounds with a cat that guards.

## 2. The game
- [x] 2.1 E and the touch button, the view from inside, becoming a ghost, tiles, marks, results, texts in both languages. Verify:
  `test/client/cage.test.ts`.
- [x] 2.2 Model, sounds, blinking, reduced motion. Verify: client tests, pictures, at most 150 draw calls on Low with six players.
- [x] 2.3 Protocol version 16. Verify: played on desktop and on a phone-sized screen, by day and in the evening, with pictures.

## 3. On
- [ ] 3.1 Balance with the net gun and everything else on, all 18 houses, day and evening. Verify: numbers in the pull request.
- [ ] 3.2 Both switches on, a new protocol version.
