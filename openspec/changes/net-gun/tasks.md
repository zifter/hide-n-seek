## 1. Rules
- [x] 1.1 Shop entry, shots, flight, hold, mask, dark, restart, switch. Verify: `test/engine/net-gun.test.ts`.
- [x] 1.2 Bots buy, shoot and dodge. Verify: `test/engine/bots-net-gun.test.ts`.

## 2. The game
- [x] 2.1 The gun in the paw, aiming, shooting with mouse and touch, shots left, texts in both languages. Verify: client tests.
- [x] 2.2 The net in flight and over a mouse, sounds, reduced motion. Verify: client tests, pictures, at most 150 draw calls on
  Low with six players.
- [x] 2.3 Protocol version. Verify: played on desktop and on a phone-sized screen, by day and in the evening, with pictures.

## 3. On
- [x] 3.1 Balance with the cage and everything else on, all 18 variants, day and evening. Verify: numbers in the PR.
- [x] 3.2 At most 150 draw calls on Low with six players, the cage and the gun, in all 18 variants: characters and the cage are
  left out of rooms that cannot be seen, all cheese is one draw and the shut cage another. Verify: `test/client/rooms.test.ts`,
  `test/client/cage.test.ts`, `test/client/cheese.test.ts`, numbers in the PR.
- [x] 3.3 Short hints for new players. Verify: `test/client/cage.test.ts`, `test/client/net-gun.test.ts`.
- [x] 3.4 A net that hits before the cage is open always counts. Verify: `test/engine/cage-gun.test.ts`.
