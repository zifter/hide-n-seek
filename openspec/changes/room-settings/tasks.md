## 1. Rules and server
- [x] 1.1 Rules with defaults, check of what comes in, protocol 19. Verify: `test/engine/room-settings.test.ts`.
- [x] 1.2 One pause: ready people, timer by the number of people, joining, leaving, restart. Verify: the same file.
- [x] 1.3 Every rule does what it says, also in Infection; rematch, new host, restart, limits. Verify: the same file.
- [x] 1.4 A new room begins with what the device of its host remembers. Verify: `test/worker/rooms.test.ts`.
- [x] 1.5 With the defaults nothing else changed. Verify: 291 seeded rounds, 94 of them Infection, give the same messages.
- [x] 1.6 Of two friends without bots, "Next" survives a short drop of either. Verify: `test/engine/room-settings.test.ts`.

## 2. The game
- [x] 2.1 The settings in the lobby, on the results and on the practice screen, in both languages. Verify:
  `test/client/room-settings.test.ts`.
- [x] 2.2 "Next" with the number of ready people. Verify: the same file.
- [x] 2.3 Controls, rules and hints follow the rules of the room. Verify: the same file.
- [x] 2.4 Whole rounds with two people and bots, and alone, on desktop, a phone upright and on its side: nothing overlaps or is cut.
  Verify: played in the browser with a check of the layout, pictures.

## 3. Balance
- [x] 3.1 No setting breaks it. Verify: bots on Normal in all three house sizes (D5).
