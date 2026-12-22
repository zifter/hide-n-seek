## 1. Rules

- [x] 1.1 Shared rules and constants: reach, standing still, holes. Verify: `test/engine/cheese.test.ts`.
- [x] 1.2 Server: placement, take, carry, drop, return, delivery, points, victory, restart, who sees what.
  Verify: the same file, one test per scenario of the spec.

## 2. Client

- [x] 2.1 The model, the piece over the head, crumbs, the carry clips, the catch replay. Verify:
  `test/client/cheese.test.ts`.
- [x] 2.2 Key, touch button, prompt, marks and counter, RU and EN. Verify: the same file and `hud.test.ts`.
- [x] 2.3 Role card, rules, first-round help and results. Verify: `session.test.ts` and screenshots.
- [x] 2.4 Played as a mouse, as the cat, with a friend in a second window, and at 844 x 390 with touch.
  Verify: screenshots, no position corrections.

## 3. Bots

- [x] 3.1 Mice fetch cheese, the cat follows only clues it could see. Verify: `test/engine/bots-cheese.test.ts`.
- [x] 3.2 A bot cat behind a chair finds the way round. Verify: `test/engine/bots-balance.test.ts`.
- [x] 3.3 The balance and the storage writes hold. Verify: `bots-balance.test.ts`, `test/worker/bots.test.ts` and the
  numbers in the design.
