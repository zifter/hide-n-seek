- [x] 1 Marks make way for each other and for the controls, with an arrow for higher and lower. Verify: `marks.test.ts`
  (five finds on one side, buttons of both roles at four phone sizes); pictures at those sizes.
- [x] 2 A phone held upright. Verify: `turn-phone.test.ts` with the real room engine, `map-per-round.test.ts`; a round
  alone and one with a friend in the browser, upright, turned, and played upright.
- [x] 3 A second item on the button, and its first hint. Verify: `round-texts.test.ts`, `touch-dom.test.ts`; pictures.
- [x] 4 Texts that lay on each other, and the words for the cage. Verify: `round-texts.test.ts`; pictures at 800x500,
  1100x650 and four phone sizes in both languages.
- [x] 5 The cat that was not seen. Looked for a cause in the code and compared two screens with the server's positions for
  five minutes of Infection: not reproduced, nothing changed.
- [x] 6 Together with `playtest-fixes-room`: a waiting start ends with the last person, the lobby and the results with the
  line at 390x664 and 760x350. Verify: `map-per-round.test.ts`, `leaving.test.ts`; both screens as host and guest.
