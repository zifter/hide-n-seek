## 1. The cat waits 15 s
- [x] 1.1 One constant for every house; texts in both languages. Verify: `test/engine/rooms.test.ts`, `test/client/i18n.test.ts` (every text
  that names the time names the real one).
- [x] 1.2 Mice and bots have a hiding spot in time in every house. Verify: `test/shared/hiding-time.test.ts`, simulated rounds.

## 2. The echo fades
- [x] 2.1 Figures, blurred spots and marks are clear for 1 s and gone after 3. Verify: `test/client/echo.test.ts`, pictures.
- [x] 2.2 The room keeps a find for as long as the screen does. Verify: `test/engine/echo.test.ts`.

## 3. The holes for the carrier
- [x] 3.1 Lights through walls and marks, the nearest one on foot stands out, only for the carrier. Verify: `test/client/cheese.test.ts`.
- [x] 3.2 The marks leave the mouse, the cage and the thumbs free. Verify: `test/client/cheese.test.ts`, pictures on a phone-sized screen.
- [x] 3.3 One more draw call at most. Verify: draw calls on Low with six players in every room of all 18 houses, with and without.

- [x] 3.4 After the review: a mark never stays on the mark of the cage, and on a very low screen it leaves the pause button and the stick
  free; a find sent again after a reconnect is shown once. Verify: `test/client/cheese.test.ts`, `test/client/echo.test.ts`.

## 4. Together
- [x] 4.1 Balance with bots before and after, Easy, Normal and Hard on small, medium and large houses. Verify: table in the pull request.
- [x] 4.2 Whole rounds as cat and as mouse, desktop and phone-sized, by day and in the evening. Verify: pictures.
