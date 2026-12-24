## 1. Rules and server
- [x] 1.1 Turning, several cats, hunt, end, points, leaving, reconnect, restart, who is told what, switch. Verify:
  `test/engine/infection.test.ts`.
- [x] 1.2 A place for a new cat from every hiding spot of every house. Verify: the same file.
- [x] 1.3 Hide and seek is unchanged. Verify: 270 seeded rounds give the same messages before and after.

## 2. The game
- [x] 2.1 Choosing the mode in the room and on the practice screen, with the reason when it cannot be chosen. Verify: client tests.
- [x] 2.2 Turning on screen, own colour, HUD, hunt, results, hiding places, texts in both languages. Verify: client tests, played on
  desktop and on a phone-sized screen, by day and in the evening, with pictures.
- [x] 2.3 At most 150 draw calls on Low with six players, five of them cats, in all 18 houses. Verify: measured from
  every place a player walks to, by day and in the evening. Two steps of the attic stairs in `big-attic` are over it (D7), in Hide
  and seek too.

## 3. Bots
- [x] 3.1 Bot cats share the house, bot mice flee from all cats. Verify: engine tests, seeded rounds.

## 4. On
- [ ] 4.1 Balance on Normal with 5, 7 and 10 players: usually one or two mice near the end, rarely all turned in the first third.
  Verify: numbers in the pull request.
- [ ] 4.2 The switch on, a new protocol version.
