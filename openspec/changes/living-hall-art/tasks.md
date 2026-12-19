# Tasks

## 1. Net (owner priority)

- [x] 1.1 Redo the butterfly net: one alpha-tested skinned draw call, handle with grip, flat hoop, deep woven bag, bag sway spring, swing with wind-up, sweep, follow-through and a whoosh trail; used in first person, the fallback and the cat rig; verify `test/client/net.test.ts` (one draw call, under 550 triangles, bag weights, weave mean alpha above the alpha test, trail only during the sweep, sway and settle) and before/after renders (close-up, cat, swing GIF, first person on a phone at Low and Medium, the cat at 8 m)

## 2. Characters

- [x] 2.1 Rewrite the mouse (upright toy proportions, scarf and backpack in the player colour), the cat (arms, collar, stripes, floppy nightcap) and a separate ghost rig; clips without crouch; verify `test/client/characters.test.ts` (clip names, no crouch, under 3k triangles with the net, player colour share, draw calls, bones)
- [x] 2.2 Clip choice from speed, airborne and carrying; one-shots for catch, caught and disguise driven by avatar events; verify the avatar tests (a swing plays catch, a disguise poofs and hides the body, a caught mouse plays caught while the ghost appears)

## 3. Living room and hall set

- [x] 3.1 Shared mesh builder and the living room and hall generator; catalog entries for every instance and lamp of the two zones, soft decor with placements, extra decor; KayKit parts added to the lock with per-file hashes; verify `assets:check`, the rebuild check and `size:check`
- [x] 3.2 Disguise variants book b and c, cactus c and slipper c at `PROP_SIZE`; verify the size test in `test/scripts/living-hall-art.test.ts`
- [x] 3.3 Check the set against the layout's colliders with the level art checks (bounds, decor rules, false openings) and a deliberate-error case; verify `test/scripts/living-hall-art.test.ts`
- [ ] 3.4 Dress the living room and the hall in game once `redesign-house-level` 2.1 ports the zones (lamps by `artId`, sofa legs when the layout gives them colliders); verify `assets:check-level` on the ported zones

## 4. Review media

- [x] 4.1 Dev preview page and `npm run art:shots`: contact sheets of every catalog group, turntables, the character clip video and room mock-ups at mouse and seeker height, written outside the repository

## 5. Review fixes (Astra, PR #12 at f7ea30e)

- [x] 5.1 Disguise transitions animate only when observed; existing disguises and rebuilt bodies stay hidden; verify the regression tests in `test/client/characters.test.ts`
- [x] 5.2 Caught body for observers who could see the mouse, revealed if disguised, outside the avatar; airborne from vertical speed without the posture argument; verify the avatar tests
- [x] 5.3 Bounds check against the union of colliders (fixture: books between shelves) and the bookcase books recessed; verify `test/scripts/check-level.test.ts` and `assets:check-level`
- [x] 5.4 Living room and hall fixture with navigation, windows, stairs and hide spots; doors and wall faces in the art scene; verify `test/scripts/living-hall-art.test.ts` at Low, Medium and High
- [x] 5.5 Phone measurements in the dressed rooms and the first-person net occlusion probe; verify `measurements.json` in the review media and the numbers in design Measurements
- [x] 5.6 Re-review (4a75296): the disguise gate counts distinct snapshot times (`lastAt` of the remote), not render frames; a rebuild ends the poof (body hidden, prop full size); verify the stale-snapshot and mid-poof rebuild tests, and net and room tests that fail on behaviour (weave open share after magnification and the alpha test, one weave layer along a ray, check results before fixture asserts)
