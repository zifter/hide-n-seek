# Tasks

## 1. Light (first PR)

- [x] 1.1 Room HDRI as fill and reflections, with source and licence recorded. Verify: the scene looks
  the same whether the HDRI or the GLBs arrive first; with the HDRI blocked the room is still lit.
- [x] 1.2 Key light and window sun with fixed shadow frusta. Verify: unit tests for the frustum and the
  window openings; sun patches on the floor in both rooms.
- [x] 1.3 Neutral tone mapping, grading, physically based code materials, anisotropic filtering. Verify:
  before and after screenshots from the same four camera spots.
- [x] 1.4 Switching Low and High during play. Verify: no WebGL errors, same brightness on both.

## 2. Ambient occlusion and quality levels (second PR)

- [x] 2.1 Ambient occlusion with capped strength. Verify: screenshots; mean brightness under the tables
  differs little between levels.
- [x] 2.2 Auto, Low, Medium and High, Auto by default, stepping down when frames are slow. Verify: unit
  tests of the step rule; the setting in RU and EN.
- [x] 2.3 Frame time before and after on a desktop and in an emulated phone. Verify: numbers in the PR,
  stating that emulation is not a real phone.

## 3. Baked light and air (third PR)

- [x] 3.1 Optional lightmap per asset on the second UV set. Verify: unit test on meshes with and
  without the second UV set; the artist's files in the game.
- [x] 3.2 Dust in the window light. Verify: screenshots; off with reduced motion and on Low.

## 4. First screen (fourth PR)

- [x] 4.1 Scene code before the models, a still picture of the room that fades into the live one. Verify:
  timed page loads at 5 and 20 Mbit/s before and after; a round started during loading.

## 5. Menu before the room (fifth PR)

- [x] 5.1 Interface and game as separate parts, the game in one file; practice waits for the room. Verify:
  page loads with the delays of an empty Cloudflare cache, before and after; starting, leaving and
  failing while the room loads.

## 6. Shared materials (sixth PR)

- [x] 6.1 Materials listed in the manifest, one copy for all models that name them. Verify: unit tests for
  sharing, a missing key or file, a lightmap, disposal and disguises; the artist's test stool in the game in
  Chromium and WebKit.

## 7. Rooms of the house (seventh PR)

- [x] 7.1 Draw only the rooms seen through the openings. Verify: unit test with rays in every variant; the
  picture with and without it; draw calls per view on Low.
- [x] 7.2 One shadow mesh per room for still things. Verify: unit test; the picture with separate and with
  merged casters; frame times when the map changes.
- [x] 7.3 One model for all its pieces. Verify: unit test; pictures before and after; the most draw calls over a full
  turn in every room of four variants.

## 8. Light of the areas (eighth PR)

- [x] 8.1 Light grid with the plan's light of each room and the glow of the stove; floors stop the sun. Verify:
  unit tests; the flat's pictures unchanged; players in all 14 rooms.
- [x] 8.2 No key shadows from the storeys above the eye. Verify: the picture of the hall with and without a cat
  upstairs, in Chromium and WebKit.

## 9. The whole house within its limits (ninth PR)

- [x] 9.1 Exact openings and pieces seen through them; the sun's shadow map without what the sun cannot reach. Verify:
  unit tests with rays; the picture with and without it at random places in all variants; draw calls and triangles
  in every room of all 18 variants, also with 6 players.
- [x] 9.2 Packed models. Verify: unit tests for a missing, broken and already unpacked file; the start of a round at 10 Mbit/s before and after.
- [x] 9.3 Memory over 30 rounds and frame times with 6 players. Verify: numbers in the PR, stating that it is not a real phone.
