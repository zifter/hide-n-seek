## 1. State, behind the switch
- [x] 1.1 Light of a round, cords and box on the maps, `lights` message, pulling a cord, `LIGHTS_OUT` and `DEV_LIGHT`.
  Verify: `test/shared/lights.test.ts` (every place in every variant), `test/engine/lights.test.ts`.
- [x] 1.2 The session tells `EveningView`, an empty one for now. Verify: `test/client/lights.test.ts`.

## 2. Rooms
- [ ] 2.1 The cat is not sent mice that are far away in a dark room, nor what gives them away. Verify: engine tests.
- [ ] 2.2 Prompt, action tile, touch button for mouse and cat, the click. Verify: client tests, both languages.
- [ ] 2.3 Bots: the cat sees by the same rule, goes to the click and switches the light on; mice use cords. Verify: bot tests.
- [ ] 2.4 Balance for small, medium and large, with and without. Verify: numbers from `scripts/house/sim.ts` in the PR.

## 3. Fuse box
- [ ] 3.1 The whole house, once per round, with prompt, sound and bots. Verify: engine, client and bot tests.
- [ ] 3.2 Balance again with both. Verify: numbers in the PR.

## 4. The look (Rendering, Artist A)
- [ ] 4.1 Evening light, dusk outside, dark rooms, lantern, light through doorways. Verify: pictures, at most 150 draw calls
  on Low with six players.
- [ ] 4.2 Models of the cord and the box. Verify: pictures in every room.

## 5. On
- [ ] 5.1 `LIGHTS_OUT` on once 2 to 4 are in. Verify: an evening round played as a mouse and as the cat, with pictures.
