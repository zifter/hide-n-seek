# Design: Art for the Branch-Line Halt, tier S

## Context

`add-halt-s-tier` built tier S of the halt in gray-box (geometry final) and listed the art in
`art-needs.md` (D8: a small country railway halt at night at mouse scale; moods per zone; one
point light per room at most; the halt within 1.5 MB). The house's art pipeline (`rich-house-art`,
`living-hall-art`) builds every model at its collider size and checks the art against the level.

## Decisions

### D1. Models in the house style
`scripts/assets/generate-halt.ts` models every art id of the list on the shared mesh builder:
chunky soft boxes, bevelled tops, flat vertex colours, the house palette plus a few halt colours
(night iron, railway green, enamel blue and white, tin). The umbrella stand and the coat rack reuse
the house models. The collider rules of `living-hall-art` D3 apply: blocks read solid to the floor
on every side; tables take their legs from the compiler; shelves put their panels and boards
where the compiler does, contents at most 4.5 cm off the back; nothing above a table top (the fit
would squash the model). New for the halt:
- **`orient: "world"`** in the catalog: stepped items (crate steps, paper bundles) are authored
  rising toward +x and placed unturned, as their colliders rise.
- **Shelves back** (`instanceBack`): the art uses the compiler's rule for the back panel, so a
  shelf with two equally near walls still puts its back on the back collider.
- **Shared bench** (`halt/bench` at 1.8 x 0.5 on the platform and 2.3 x 0.45 in the hall): slim
  4.5 cm legs 1 cm in from the corners stay inside the 7 cm leg colliders at both sizes.

### D1b. Owner decisions (2026-12-20)
The stove gets a cast-iron flue pipe to the ceiling on the thin flue collider the level added
(`halt/stove-flue`), and the hall a brass station gasolier with four frosted tulip shades
(`lamp/halt-hall`, ceiling mount) instead of the borrowed house pendant.

### D2. Night by mood
`src/client/art/moods.ts`: a level with a `moonlight` zone is lit as night (dark-blue sky and fog,
a cool moon over the whole level with a shadow camera covering every zone, a dim cool ambient
with a warm floor bounce, a warm fill). Lamp pools and point lights take their tint from the
zone's mood (warm in the hall, café, kitchen and ticket office, cool white in the corridor).
Lamps use their own art when the catalog marks the item `mount: "ceiling"` (platform lanterns,
ticket-office shade, café globe, corridor cage light), with a hanger up to the zone's ceiling;
other art ids keep the pendant. Real point lights (High only) follow the brief: at most one per
zone (its first lamp) and at most `QUALITY.high.pointLights` (4) active, a fixed set moved each
frame to the candidates nearest the camera (a constant light count, no shader recompiles), dimmed
with their lamp when a ghost flickers it. Every lamp keeps its bulb and pool.

### D3. Structure kit by mood
Wall, floor and ceiling materials per zone (`surfacesFor`): brick, stone flags and a plank canopy
on the platform, with a painted night backdrop (track, picket fence, hills, stars, a signal) on
its north wall, which is solid in the collision; plaster over a green dado with wood floors in the
hall, ticket office and café; painted brick and quarry tiles in the corridor; white tiles and
quarry tiles in the kitchen. House moods keep the house look. Mouse gaps (the ticket hatch, the
kitchen pass) are cut out of the wall art: the art drew a solid wall where the collision is open.

### D4. Doors fold against the wall
Open doors were drawn square into the room (the compiled `openYaw`); in the halt they stood in
walkways the collision keeps free (the gap check failed on six moves). The art now folds an open
door flat against the wall beside its doorway, on the side it opened to (`doorArt`, used by the
dresser, the gray-box scene and the check). The prank swing (`doorPrankYaw`) turns a folded door
away from the wall into the room it opened to, back toward its compiled open angle, never through
the wall; a closed door still only rattles in its frame. This also changes the house's look.

### D5. The belt
A separate plane on the belt's top with a slat and chevron texture scrolling at the instance's
surface velocity (`beltOffset`, 0.8 m/s west), one draw call; the belt body is a static model.

### D6. Decor scoped by level
Zone ids repeat between levels (both have a hall and a kitchen), so soft decor is chosen by level
(`decorFor`): the halt's timetable board, enamel sign, station clock and posters.

### D7. One pack
The halt rides in the shared pack (822 KB of the 1.5 MB level budget;
the pack was 517 KB): per-level packs are not needed yet.

## Measurements (dev preview, the game's dresser, 844 x 390 CSS px)

| View | Low draw calls / triangles | Medium draw calls / triangles |
|---|---|---|
| platform (seeker) | 83 / 72k | 85 / 72k |
| platform (mouse) | 76 / 70k | 78 / 70k |
| ticket office | 48 / 62k | 50 / 62k |
| waiting hall (seeker) | 76 / 70k | 78 / 70k |
| waiting hall (mouse) | 71 / 69k | 73 / 69k |
| café | 43 / 60k | 45 / 60k |
| staff corridor | 69 / 69k | 71 / 69k |
| kitchen | 32 / 48k | 34 / 48k |

GPU: 4.7 MB textures, 6.3 MB geometry; render targets 1.4 MB (Low) and 11.3 MB plus a 4 MB shadow
map (Medium). Inside `rich-house-art` D9 (150 draw calls, 300k triangles). Frame times on the
reference phones are `add-halt-s-tier` 3.2.

## Risks / Trade-offs

- **Zone neighbours**: the "drawn" check needs the halt's neighbour lists to cover every line of
  sight through doors; `add-halt-s-tier` adds the missing pairs (cafe-corridor, cafe-ticket,
  hall-kitchen, kitchen-platform).
- **Canvas textures** add 4.7 MB of GPU textures; they could move to the pack as compressed
  textures if memory gets tight on the phones.
