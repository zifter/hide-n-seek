# Design: Living room and hall art, polished characters

## Context

`rich-house-art` defines the art direction (D1), licensing (D2), pipeline (D3), dressing and the
art-to-collision checks (D4), characters (D6) and variant identity (D7). Its kitchen pilot built
the pipeline, a procedural mouse and cat, and the kitchen set. This change continues group 3
(characters and props) for the next two rooms of the `redesign-house-level` layout: the living
room (x -1..10, z -8..-1) and the hall (x -6..-1, z -1..6), whose instances, sizes and collider
shapes are in `openspec/changes/redesign-house-level/layout/level-layout.json` and `zones.md`.
Those zones are not yet in the `LevelDef` (`redesign-house-level` 2.1), so this change ships the
art and checks it against the layout's colliders, ready for dressing.

Owner decisions that apply (2026-12-19): the seeker is a big ginger cat in a nightcap with a net;
mice wear the player colour on a scarf and a small backpack; crouching is removed from the game;
the net was redone first on the owner's request (readable at 1 m and 8 m, first and third person,
Low and Medium, a deep mesh bag, sway, a swing with a whoosh). Scripted modelling in TypeScript
is accepted; Blender is not added to CI.

## Decisions

### D1. Scripted modelling in the repository, CC0 kitbash
Furniture is modelled by code in `scripts/assets/generate-house.ts` on a shared builder
(`scripts/assets/mesh.ts`: soft boxes with rounded corners and bevelled tops, lathes, rods,
low-poly balls, all flat-shaded with vertex colours from one palette). This keeps one consistent
chunky style with the kitchen, matches the collider shapes exactly and rebuilds byte for byte in
CI (the rebuild check), with provenance naming every generator file and its git blob. CC0 KayKit
Furniture Bits parts (already locked) are kitbashed in where they fit the style: oval rugs,
cushions, picture frames, a book set and a medium cactus; their files and hashes are added to the
source lock. Blender is not used: it is not in CI and the outputs would need a second evidence
path.

### D2. One palette, toy-diorama shapes
The palette is shared with the kitchen (cream, honey wood, walnut, terracotta, sage, dusty blue,
navy, mustard, brick, brass). Shapes are chunky with soft corners; details (brick courses, piano
keys, piping, buttons, tassels) are thin proud strips or small balls inside the collider box.

### D3. Art matches the collision by construction
Each model is authored at its layout size (x along the wall, y up, z depth, front +z) and the
build fits it to the instance box, so it never leaves the collider union:
- **block** items look solid to the floor on every side (skirts, plinths, drum bases), because the
  false-opening check probes each side at 0.15 m;
- **table** items take their top and leg boxes from the compiler (`instanceBoxes`), so legs stand
  exactly where the leg colliders are; aprons stay inside the top's footprint above mouse height;
- **shelves** put the back panel, side panels and boards exactly at the compiled levels; books
  lean on the back and side panels, so the shelves stay open for mice and the book disguise;
- **raised** items (sofa seat and back, piano keys, radiator) stay within their raised box;
- soft decor stays below the step height (0.3 m) or hangs on a wall.
Free-standing items that are clearly longer along z than x now turn a quarter instead of being
stretched (placement `freeYaw`); no kitchen item changes.

Layout limits found (passed to the level designer by the coordinator): the sofa seat has no leg
colliders, so its art cannot have legs (four turned legs ship as `living/sofa-legs` for when the
layout adds them); the armchair and rocker are 0.45 m blocks, so their backs stay within 0.5 m.

### D4. Living room and hall set
Living room: fireplace (brick, shallow sooty firebox with grate, logs and fender, honey mantel),
stone hearth, wicker log basket, tufted footstool, sofa seat and back (cushions, bolsters,
buttons), floor cushion, side table with doily, coffee table, low rocker, club armchair, upright
piano with keyboard and bench, sheet music stack, bookcase, step stool, radiogram (variant b: TV
stand with a CRT set), floor lamp (bulb: `lamp/living`), yarn basket, velvet curtains with a
pelmet. Hall: console table with turned legs, umbrella stand with umbrellas and a cane, coat stand
with a coat, scarf and hat, shoe rack, radiator, banister on a solid string board, newspaper
stack, panelled stair wall, table lamp (`lamp/hall`). Soft decor with placements
(`LIVING_HALL_DECOR`): oval rug, hall runner, mantel clock and frames, wall frame, sofa cushions,
corner plants, books on the coffee table, mirror, telephone, shoes and wellies. Extra decor for
later rooms: cardboard boxes, a black pair of shoes.

### D5. Characters
- Mouse: upright vinyl-toy proportions (big head and ears, short body), eyes with a glint,
  blushing cheeks, whiskers, a tapered two-bone tail; scarf ring, knot and two fluttering ends,
  backpack with flap, pocket, buckle and straps, all in the player colour (between 5% and 35% of
  the vertices). Bones: pose, torso, head, ears, arms, legs, tail, tail tip, scarf end, backpack.
- Cat: arms (the right paw holds the net), a bell collar in the player colour, tabby stripes on
  the back, eyelids, inner ears, a two-part nightcap whose tip flops on its own bone.
- Ghost: its own rig, a translucent spirit (opacity 0.6, faint emissive) with the mouse head, a
  wispy tail and the scarf in the player colour.
- Clips: mouse idle, run, jump, carry, caught, disguise; cat idle, run, jump, catch; ghost idle,
  run. No crouch. The loop is chosen from speed, airborne and carrying. One-shots: catch on the
  swing start (returns to the loop), caught on the mouse-to-ghost switch (the mouse body plays it
  while the ghost appears, then is removed), disguise when a disguise starts (the mouse spins and
  shrinks while the prop grows in 0.35 s; held until the disguise drops).
- Budgets: mouse 1.9k triangles, cat 2.4k plus the net 0.48k (2.9k), ghost 1.3k; one skinned
  mesh per character (plus its blob shadow; the cat adds the net's one draw call).

### D6. Review renders
`art-preview.html` (dev only, not built) renders contact sheets, turntables, the character clips,
room mock-ups assembled from the layout, and the net shots, with the game's lights, materials
and tone mapping. `npm run art:shots -- --out <dir>` drives it in headless Chrome and writes PNG,
GIF and MP4 (ffmpeg) to a folder outside the repository.

### D7. The net
One SkinnedMesh with an alpha-tested material, so one draw call and no transparency sorting: a
wooden handle (2.1 cm radius) with a striped grip wrap and a brass ferrule, a flat navy hoop (0.24
m) that reads from above in first person and from the side in third person, a cloth rim band,
and a deep bag (0.5 m) with a woven pattern from a 32 x 32 generated texture (lines alpha 1,
cells alpha 0; the mipmaps average about 0.44, above the 0.3 alpha test, so from 8 m the bag
reads as a solid pale shape instead of vanishing). The bag has its own bone with skin weights
from 0 at the rim to 1 at the tip; a damped spring drives it from the hoop's world velocity, so it
trails when the cat runs or swings and settles at rest. The swing: wind-up (raise and pull, ease
out, `NET.windUpMs`), the sweep (down and across with a wrist roll, ease in-out, `NET.swingMs`),
and a 180 ms follow-through; a pale alpha-blended whoosh ribbon follows the hoop during the sweep
and fades in 140 ms. The same net is used in first person, by the fallback and by the cat rig.
480 triangles.

## Measurements

| | Before (main) | After |
|---|---|---|
| Art pack GLB | 206 KB | 529 KB |
| Pack triangles (all parts) | 10.6k | 29.0k |
| Decoded geometry on the GPU | 255 KB | 887 KB |
| Palette textures (GPU) | 699 KB | 699 KB |
| Living room placed triangles | n/a | 11.4k (21 instances, 8 decor, 10 props) |
| Hall placed triangles | n/a | 5.6k (8 instances, 6 decor) |
| Mouse / cat + net / ghost triangles | 1.0k / 2.2k + net / capsule | 1.9k / 2.9k / 1.3k |
| Net draw calls | 3 | 1 (+1 trail only during the sweep) |

Against the budgets of `rich-house-art` D9: per-file 2 MB and first-visit 8 MB hold (the size
check passes); 150 draw calls and 300k visible triangles on Medium leave ample room (a room plus
its neighbour is about 30k triangles); every character stays under 3k triangles. Device frame
times are not measured here (`rich-house-art` 1.7 and 5.3 need the phones).

## Risks / Trade-offs

- **Pack growth for unused art**: until the living room and hall are dressed in game, the kitchen
  round downloads 0.32 MB of art it does not show. Accepted (well under the budget); per-zone packs
  can come with `rich-house-art` 4.1 if needed.
- **Procedural look**: the code-built furniture is simpler than hand-modelled assets; the style is
  kept deliberately chunky so it reads as a toy diorama, and any model can be replaced through
  the same catalog entry.
- **Layout gaps**: the sofa floats until its legs get colliders; the armchair and rocker look low.
