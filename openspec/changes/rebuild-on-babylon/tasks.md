# Tasks: Milestone 1, the first playable

## 1. Skeleton

- [ ] 1.1 Add Vite, TypeScript, Vitest, wrangler and `@babylonjs/core`; `npm run dev` serves an
  empty Babylon scene and the Worker together. Verify: the page shows the scene on desktop and on a
  phone over `npm run tunnel`.
- [x] 1.2 Move `design/ui` styles, fonts and i18n tables into `src/client/ui`. Verify: the title
  screen renders in the UI v3 look in RU and EN.
- [x] 1.3 `npm run build` prints the gzipped client size. Verify: the build log shows it, under 2 MB.
- [x] 1.4 CI runs typecheck, `npm test` and `npm run build` again, next to the config and OpenSpec
  checks. Verify: CI green on the PR.

## 2. Movement (shared)

- [x] 2.1 `step()`: capsule against boxes, gravity, jump, step-up, wall sliding, one body height.
  Verify: Vitest cases for walking into a wall, sliding, steps, falling and jumping onto a box.
- [x] 2.2 Line of sight and ray against boxes. Verify: Vitest cases through a wall and a doorway.

## 3. The flat and the scene

- [x] 3.1 Map definition of the flat (boxes, props, spawns, hiding spots, waypoints). Verify: Vitest
  checks spawn counts and that every spawn stands on a floor.
- [x] 3.2 Load and place GLB assets from the map definition (LODs wired, static meshes frozen);
  collision boxes as flat placeholders where an asset is missing, and a development toggle that
  draws the boxes over the art. Verify: walking in the flat with the toggle on, the boxes match the
  visible furniture.
- [x] 3.3 Directional key light with a shadow generator and a hemispheric fill; High and Low settings.
  Verify: characters and furniture cast soft shadows; the setting changes the map size.
- [x] 3.4 Role cameras (third-person with wall pull-in, first-person cat, free-fly ghost). Verify: by
  hand in a corner and under a table.
- [ ] 3.5 Frame rate, triangle and draw-call overlay in development. Verify: the overlay shows the
  three numbers on a phone.

## 4. Assets (made by Astra 6.3 workers, owner accepts each)

- [x] 4.1 Asset workbench page (development only): builds an asset from `assets/src/<id>.ts`, shows
  it on the fixed stage with the game's lights, renders the reference screenshots and exports the
  GLB with LODs. Verify: a sample asset round-trips to a GLB that loads in the game.
- [x] 4.2 `npm run assets:check` with `assets/budgets.json` (the class budgets of design D6), run in
  CI. Verify: Vitest cases with a GLB over budget, one without LOD1 and one without screenshots fail.
- [x] 4.3 Mouse and cat with the net: skinned GLBs from the character sheets, player colour as a
  material parameter, clips idle, walk, run, jump, net swing, caught. Verify: reference screenshots
  accepted by the owner; budget check green; the net swing timing matches the server catch window.
- [x] 4.4 The flat's room kit (walls, floors, doors, windows for kitchen, living room, hall). Verify:
  screenshots accepted; budget check green.
- [x] 4.5 The flat's furniture and props (about 15 large, 20 small, including the disguise objects
  for milestone 2). Verify: screenshots accepted; budget check green; collision toggle matches.
  Placed in the game by the change `place-flat-kit`.

## 5. Room server and game loop

- [x] 5.1 Worker and Room Durable Object: create, join by code and link, lobby, host (specs
  `game-rooms`, `game-hosting`). Verify: Workers Vitest pool tests for create, join and full room.
- [x] 5.2 Round phases, roles, timers, catches with server checks, results (specs `round-lifecycle`,
  `seeker-tagging`, `realtime-sync`). Verify: Workers Vitest tests of a round to the end both ways.
- [x] 5.3 Client net: snapshots, interpolation, local prediction with `step()`. Verify: two browsers
  see each other move smoothly; a catch shows on both.
- [x] 5.4 Caught mice become free-flying ghosts (no pranks yet). Verify: by hand.

## 6. Bots and solo

- [x] 6.1 Bots in the room: seeker and mouse behaviour on the flat's waypoints. Verify: Vitest walks
  every waypoint link with `step()`; a Workers test plays a bot round to the end.
- [ ] 6.2 Play solo from the title screen as cat or mouse (spec `solo-play`). Verify: by hand on
  desktop and phone.

## 7. Phones and release

- [ ] 7.1 Touch controls per role in UI v3 (joystick, drag to look, role buttons, safe areas).
  Verify: a full round on a phone in both roles.
- [ ] 7.2 Playtest on a Galaxy A52-class Android and an iPhone 11 with 6 players. Verify: 30 fps on
  Low with the frame rate overlay; results noted in the PR.
- [ ] 7.3 Owner approval step: the owner plays the build and decides whether it replaces production.
  Only after an explicit approval, remove the "Not before the Babylon.js build exists" step from
  `.github/workflows/deploy.yml` and run the manual deploy. Verify: nooks.zifter.dev serves the
  Babylon build.
