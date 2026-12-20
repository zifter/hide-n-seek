# Tasks: Remove crouching

## 1. Shared rules

- [x] 1.1 Remove the crouch height, crouch speed and crouching posture (`BodyDims`, `MOVE`, `Posture`), the crouch input and forced crouch in `stepWalker`, and the posture argument of `bodyHeight`, `netOrigin` and the sweep; verify `test/shared/physics.test.ts` (a gap lower than the mouse blocks it, a 0.45 m gap lets a mouse in and keeps the seeker out), `test/shared/los.test.ts`, `npm run typecheck`
- [x] 1.2 One walking speed in the server speed check; verify `test/shared/movement.test.ts`
- [x] 1.3 Disguised body = mouse body; verify `test/shared/disguise.test.ts` (a disguise cannot slide under a gap lower than the mouse, and where it stops a mouse fits)
- [x] 1.4 Protocol v2: posture standing or airborne, the old value 1 is malformed, v1 messages (including moves on an open socket) close with 4002 "reload"; verify `test/shared/protocol.test.ts` and `test/worker/room.test.ts` (during seeking a legal 5 cm v2 step of the seeker is applied, the same step from a v1 client closes its open socket and is not applied)
- [x] 1.5 Restore repairs old state: postures normalized, seeker and hider positions that do not fit moved to the nearest free place (`src/shared/pose.ts`); verify `test/engine/restore.test.ts` (a crouched seeker under the MVP table is moved next to it, a mouse under the attic rail is moved 0.19 m along the attic floor rather than down to the stairs because candidates are ranked by settled 3D distance, posture 1 in checkpoint, attachment and disconnect state is normalized, no snapshot carries it)

## 2. Level format, validator and levels

- [x] 2.1 Remove the `crouch` nav move, the crouch controller and the crouched free space; hide spots fit a mouse at full height; seeker samples standing; carry moves are walks; verify `test/shared/level/validate.test.ts` (a deep 0.40 m gap fails the clearance rule, a 0.22 m gap is closed to the mouse) and `test/scripts/check-level.test.ts`
- [x] 2.2 Kitchen pilot: the move to "Under the kitchen table" is a walk; verify `test/shared/level/kitchen.test.ts` (no crouch moves, every hide spot fits a standing mouse, the table spot is walked both ways), `npm run level:check` green on every tier, `npm run level:stamp`
- [x] 2.3 MVP house: the low kitchen cabinet's gap is 0.45 m; verify `test/shared/physics.test.ts` (0.45 m gap) and the full test run
- [x] 2.4 Rebuild the asset manifest for the new level hash; verify `npm run assets:rebuild-check` under Node 22 and `npm run assets:check-level`

## 3. Bots

- [x] 3.1 Remove crouch from the brain output, the seeker and mouse brains, the driver, perception (size factor, eye height) and the planner cost; verify `test/engine/bots.test.ts`, `test/engine/perceive.test.ts` and `npm run bench:bots` within the D7 budget

## 4. Client

- [x] 4.1 Remove Shift crouch, the touch crouch button and its CSS, the toggle setting and its pause-panel checkbox; verify `test/client/touch.test.ts` (no crouch button for any role, the hider and seeker button sets, an old stored `toggleCrouch` is dropped)
- [x] 4.2 Remove the crouch clips of the mouse and the cat and the crouch scaling of the avatar; verify `test/client/characters.test.ts`
- [x] 4.3 Remove the crouch hint and labels in English and Russian; verify `test/client/i18n.test.ts` (both tables have the same keys)
- [x] 4.4 Check on a phone that the hider and seeker button layouts have no gap where the crouch button was; verify screenshots at 390 x 844 and 844 x 390 in the PR (outside the repository)
  - Done: the real `TouchInput` and the built CSS rendered in headless Chrome per role (hider, seeker, ghost) at both sizes; paths in the PR. A check on a real phone stays in `docs/playtest.md`.

## 5. Specs

- [x] 5.1 Spec deltas for `player-controls`, `hider-disguise`, `game-map` and `realtime-sync`; in-place edits of the in-flight changes; verify `openspec validate --all --strict`
