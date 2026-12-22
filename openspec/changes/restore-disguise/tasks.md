## 1. Rules

- [x] 1.1 Shared rules: nearest object, box, tail, wobble schedule. Verify: `test/engine/disguise.test.ts`.
- [x] 1.2 Server: charges, overlap, slow movement, expiry, restart, net, who sees what. Verify: the same file,
  one test per scenario of the spec.
- [x] 1.3 Objects near every hiding spot. Verify: `test/shared/flat.test.ts` (within 3 m of each spot, at least
  four of each kind) and the map's walking tests.

## 2. Client

- [x] 2.1 The object's model, tint, tail, wobble and the change with its puff and clips. Verify:
  `test/client/disguise.test.ts`; screenshots beside real objects.
- [x] 2.2 Key, touch button, prompt and countdown, RU and EN. Verify: `hud`, `touch-dom` and `session` tests;
  played on desktop and at 844 x 390 with touch.
- [x] 2.3 Name and faint outline for friends, nothing for the cat. Verify: session test; played in three windows.
- [x] 2.4 Role card, rules and the cat's tip explain it. Verify: screenshots of a first solo round.

## 3. Bots

- [x] 3.1 Mice use it, the cat suspects only what it saw. Verify: `test/engine/bots.test.ts`.
- [x] 3.2 The balance of `bot-cat-balance` holds. Verify: `test/engine/bots-balance.test.ts` and the numbers in
  the design.

## 4. Assets

- [x] 4.1 Baked light of the floor and walls and the title still with the new objects. Verify:
  `npm run assets:check`; the room models come out byte for byte the same.
