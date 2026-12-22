# The house: asset list

Generated from the map by `npm run house:assets`; do not edit by hand. Frame, naming, LODs and materials are as in
[README.md](README.md): metres, origin at the bottom centre, the front faces +Z at yaw 0. The collision boxes are the truth: a visible
surface stays within 1 cm of them, and no part of the model reaches into a space the notes keep free.

- **Look:** the retro flat's (teal, cream, red, warm wood), with each area's own light and accent.
- **Budget:** large pieces up to 700 KB, small ones up to 200 KB; aim for 200 KB and 40 KB. An area should stay below 1.5 MB with its shell.
- **Mouse size:** 0.36 m high, 0.32 m wide. It needs 0.42 m of free height and jumps 0.70 m.
- **See it in the game:** `DEV_MAP=house:garden+cellar npm run dev`, then `/?walk=mouse`; the Boxes button shows the collision.
- **Frozen** areas do not change without a message to their artist. Room shells (walls, floors, stairs, railings) are not frozen yet and are not listed.

## Hall and locked doors

The flat's hall. The locked doors appear in every area, so they belong to the first delivery. **Furniture frozen 2026-12-22.**

| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |
| --- | --- | --- | --- |
| `house/settle-short` (large) | 0.8 x 0.52 x 0.5 | `hall-settle` (2.5, 0, 6.36), 0° | The short sister of the gallery settle; a hiding spot under it, open on the long sides. |
| `house/door-locked` (large) | 1 x 2.1 x 0.18 | every doorway that is shut in the round | Shuts a doorway that is not part of the round. Locked at first sight from both sides: two boards nailed across, a big padlock. No gap at the floor, or mice try to get under. |
| `house/gate-locked` (large) | 2 x 2.1 x 0.18 | every doorway that is shut in the round | The same for the 2 m archways: two leaves. |

Reused: `flat/shoe-rack`, `flat/wardrobe`, `flat/bench`, `flat/coat-stand`, `flat/tv-stand`, `flat/bookcase`, props (slipper, mug, book, cactus).

<details><summary>Collision boxes in the piece's own frame</summary>

```
house/settle-short (hall-settle)
  x -0.4..0.4  y 0.42..0.52  z -0.25..0.25
  x -0.4..-0.34  y 0..0.42  z -0.25..-0.19
  x 0.34..0.4  y 0..0.42  z -0.25..-0.19
  x -0.4..-0.34  y 0..0.42  z 0.19..0.25
  x 0.34..0.4  y 0..0.42  z 0.19..0.25
house/door-locked (house/door-locked)
  x -0.5..0.5  y 0..2.1  z -0.03..0.03
  x -0.5..0.5  y 0.55..0.73  z -0.07..0.07
  x -0.5..0.5  y 1.35..1.53  z -0.07..0.07
  x -0.12..0.12  y 0.92..1.2  z -0.09..0.09
house/gate-locked (house/gate-locked)
  x -1..1  y 0..2.1  z -0.03..0.03
  x -1..1  y 0.55..0.73  z -0.07..0.07
  x -1..1  y 1.35..1.53  z -0.07..0.07
  x -0.12..0.12  y 0.92..1.2  z -0.09..0.09
```

</details>

## Stair hall

Two storeys, sunset light, red wood. Landmark: the tower clock. **Furniture frozen 2026-12-22.**

| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |
| --- | --- | --- | --- |
| `house/clock-tower` (large) | 1.2 x 4.45 x 1 | `clock-tower` (9.55, 0, 12.9), 0° | The mice's own staircase. Hollow and open to +z (no glass there). Inside, six flat ledges 0.48 m apart, alternating right and left. Mouse doors at the foot in both sides: 0.42 m high in the left one (-x), 0.95 m in the right one (+x). Way out in the dial side, top left (x -0.55 to -0.05, y 2.88 to 3.30). Cheese lies on the fifth ledge (y 2.40). The dial is on -z, seen from the gallery. |
| `house/garland-beam` (large) | 0.42 x 0.08 x 0.9 | `beam` (9.21, 2.8, 11.95), 0° | A flat plank from the clock to the gallery that mice walk on. A garland may hang below it. |
| `house/piano` (large) | 1.4 x 1.15 x 0.6 | `piano` (5.36, 0, 11.6), 90° | Hiding spot under it: the space under the keyboard stays open from the front. |
| `house/piano-bench` (large) | 0.8 x 0.47 x 0.4 | `piano-bench` (6.3, 0, 11.6), 90° | Mice run under it. |
| `house/sideboard` (large) | 1.6 x 0.85 x 0.42 | `sideboard` (11.6, 0, 13.2), 180° | Hiding spot under it, 0.42 m high at least, open on the long sides. |
| `house/cat-basket` (small) | 0.8 x 0.1 x 0.8 | `cat-basket` (13.3, 0, 11.3), 0° | The cat's start in small rounds; flat cushion, no rim above 0.10 m. |
| `house/chest` (large) | 1 x 0.45 x 0.56 | `gallery-chest` (6, 2.88, 10.4), 0° | Solid. Hiding spot beside it; flat lid with a book on it. |
| `house/settle` (large) | 1.4 x 0.52 x 0.5 | `gallery-sofa` (13.65, 2.88, 12.6), 270° | Hiding spot under it, 0.42 m high at least, open on the long sides. |

Reused: props (book, mug, cactus).

<details><summary>Collision boxes in the piece's own frame</summary>

```
house/clock-tower (clock-tower)
  x -0.6..-0.55  y 0.42..4.3  z -0.5..0.5
  x 0.55..0.6  y 0.95..4.3  z -0.5..0.5
  x -0.6..-0.55  y 0..0.42  z -0.5..-0.2
  x -0.6..-0.55  y 0..0.42  z 0.25..0.5
  x 0.55..0.6  y 0..0.95  z -0.5..-0.2
  x 0.55..0.6  y 0..0.95  z 0.25..0.5
  x -0.55..0.55  y 0..2.88  z -0.5..-0.45
  x -0.05..0.55  y 2.88..4.3  z -0.5..-0.45
  x -0.55..-0.05  y 3.3..4.3  z -0.5..-0.45
  x -0.6..0.6  y 4.3..4.45  z -0.5..0.5
  x 0.05..0.55  y 0.44..0.48  z -0.45..0.5
  x -0.55..-0.05  y 0.92..0.96  z -0.45..0.5
  x 0.05..0.55  y 1.4..1.44  z -0.45..0.5
  x -0.55..-0.05  y 1.88..1.92  z -0.45..0.5
  x 0.05..0.55  y 2.36..2.4  z -0.45..0.5
  x -0.55..-0.05  y 2.84..2.88  z -0.45..0.5
house/garland-beam (beam)
  x -0.21..0.21  y 0..0.08  z -0.45..0.45
house/piano (piano)
  x -0.7..0.7  y 0..1.15  z -0.3..0.02
  x -0.7..0.7  y 0.55..0.7  z 0.02..0.3
  x -0.7..-0.6  y 0..0.55  z 0.22..0.3
  x 0.6..0.7  y 0..0.55  z 0.22..0.3
house/piano-bench (piano-bench)
  x -0.4..0.4  y 0.42..0.47  z -0.2..0.2
  x -0.4..-0.35  y 0..0.42  z -0.2..-0.15
  x 0.35..0.4  y 0..0.42  z -0.2..-0.15
  x -0.4..-0.35  y 0..0.42  z 0.15..0.2
  x 0.35..0.4  y 0..0.42  z 0.15..0.2
house/sideboard (sideboard)
  x -0.8..0.8  y 0.42..0.85  z -0.21..0.21
  x -0.8..-0.73  y 0..0.42  z -0.21..-0.14
  x 0.73..0.8  y 0..0.42  z -0.21..-0.14
  x -0.8..-0.73  y 0..0.42  z 0.14..0.21
  x 0.73..0.8  y 0..0.42  z 0.14..0.21
house/cat-basket (cat-basket)
  x -0.4..0.4  y 0..0.1  z -0.4..0.4
house/chest (gallery-chest)
  x -0.5..0.5  y 0..0.45  z -0.28..0.28
house/settle (gallery-sofa)
  x -0.7..0.7  y 0.42..0.52  z -0.25..0.25
  x -0.7..-0.64  y 0..0.42  z -0.25..-0.19
  x 0.64..0.7  y 0..0.42  z -0.25..-0.19
  x -0.7..-0.64  y 0..0.42  z 0.19..0.25
  x 0.64..0.7  y 0..0.42  z 0.19..0.25
```

</details>

## Winter garden (conservatory)

Two storeys of glass, daylight, greens. Landmark: the lemon tree. **Furniture frozen 2026-12-22.**

| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |
| --- | --- | --- | --- |
| `house/lemon-tree` (large) | 2 x 3.6 x 2 | `tree` (-1.6, 0, 6), 0° | Solid tub, a mouse hides behind it. The crown is out of reach; keep it above 2.3 m. |
| `house/planting-table` (large) | 0.7 x 0.92 x 2.4 | `planting-1` (-2.7, 0, 2.6), 0° | Hiding spot under it, 0.42 m high at least, open all round. The plants on top may be soft and higher than the box. |
| `house/planting-table-short` (large) | 0.7 x 0.92 x 1.6 | `planting-2` (-1.5, 0, 3.1), 0° | Mice run under it, open all round. Matches the long one. |
| `house/plant-steps` (large) | 1.6 x 0.9 x 0.84 | `cactus-steps` (-0.5, 0, 3.2), 270° | Three flat steps with real cacti on them: here a mouse poses as a cactus. No fixed plants on the steps. |
| `house/potting-table` (large) | 1.6 x 0.8 x 0.6 | `potting` (-1.6, 0, 9.6), 180° | Hiding spot under it; flat top with a jar and a mug. |
| `house/rain-barrel` (large) | 0.64 x 0.85 x 0.64 | `rain-barrel` (-0.45, 0, 6.75), 0° | Solid. Hiding spot behind it. |
| `house/pot-stack` (small) | 0.44 x 0.46 x 0.44 | `pot-stack` (-2.6, 0, 9.65), 0° | Solid. |

Reused: props (cactus, jar, mug).

<details><summary>Collision boxes in the piece's own frame</summary>

```
house/lemon-tree (tree)
  x -0.6..0.6  y 0..0.46  z -0.6..0.6
  x -0.11..0.11  y 0.46..2.3  z -0.11..0.11
  x -1..1  y 2.3..3.6  z -1..1
house/planting-table (planting-1)
  x -0.35..0.35  y 0.42..0.8  z -1.2..1.2
  x -0.35..-0.27  y 0..0.42  z -1.2..-1.12
  x 0.27..0.35  y 0..0.42  z -1.2..-1.12
  x -0.35..-0.27  y 0..0.42  z 1.12..1.2
  x 0.27..0.35  y 0..0.42  z 1.12..1.2
  x -0.3..0.3  y 0.8..0.92  z -1.15..1.15
house/planting-table-short (planting-2)
  x -0.35..0.35  y 0.42..0.8  z -0.8..0.8
  x -0.35..-0.27  y 0..0.42  z -0.8..-0.72
  x 0.27..0.35  y 0..0.42  z -0.8..-0.72
  x -0.35..-0.27  y 0..0.42  z 0.72..0.8
  x 0.27..0.35  y 0..0.42  z 0.72..0.8
  x -0.3..0.3  y 0.8..0.92  z -0.75..0.75
house/plant-steps (cactus-steps)
  x -0.8..0.8  y 0..0.3  z 0.14..0.42
  x -0.8..0.8  y 0..0.6  z -0.14..0.14
  x -0.8..0.8  y 0..0.9  z -0.42..-0.14
house/potting-table (potting)
  x -0.8..0.8  y 0.75..0.8  z -0.3..0.3
  x -0.8..-0.74  y 0..0.75  z -0.3..-0.24
  x 0.74..0.8  y 0..0.75  z -0.3..-0.24
  x -0.8..-0.74  y 0..0.75  z 0.24..0.3
  x 0.74..0.8  y 0..0.75  z 0.24..0.3
house/rain-barrel (rain-barrel)
  x -0.32..0.32  y 0..0.85  z -0.32..0.32
house/pot-stack (pot-stack)
  x -0.22..0.22  y 0..0.46  z -0.22..0.22
```

</details>

## Pantry

One amber bulb, honey wood. Landmark: the yellow cheese safe. **Furniture frozen 2026-12-22.**

| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |
| --- | --- | --- | --- |
| `house/pantry-shelves` (large) | 2.4 x 1.9 x 0.5 | `rack-a` (15.65, 0, 2.4), 90°<br>`rack-b` (15.65, 0, 6.9), 90° | Seen through from both sides, no back. Boards at 0.46 and 0.92 m are hiding places and carry real jars, so keep them flat and empty; the second one starts 0.6 m from the end. Goods belong on the top board (1.90 m). |
| `house/cheese-safe` (large) | 1 x 0.9 x 0.6 | `cheese-safe` (16.7, 0, 0.32), 0° | Solid. Cheese lies on its flat top (0.90 m). Hiding spot behind its right side. |
| `house/flour-sacks` (small) | 0.56 x 0.46 x 0.56 | `flour` (15.9, 0, 0.35), 0° | A step to the cheese safe: flat enough to stand on at 0.46 m. |
| `house/crate` (small) | 0.56 x 0.42 x 0.56 | `onions` (14.35, 0, 9.65), 0° | Solid, flat lid. A step for mice. |
| `house/step-stool` (small) | 0.5 x 0.8 x 0.5 | `ladder` (15.65, 0, 5.38), 180° | Solid steps, flat treads. |

Reused: props (jar, mug).

<details><summary>Collision boxes in the piece's own frame</summary>

```
house/pantry-shelves (rack-a, rack-b)
  x -1.2..1.2  y 0.42..0.46  z -0.25..0.25
  x -0.6..1.2  y 0.88..0.92  z -0.25..0.25
  x -1.2..1.2  y 1.86..1.9  z -0.25..0.25
  x -1.2..-1.16  y 0..1.9  z -0.25..-0.21
  x -1.2..-1.16  y 0..1.9  z 0.21..0.25
  x 1.16..1.2  y 0..1.9  z -0.25..-0.21
  x 1.16..1.2  y 0..1.9  z 0.21..0.25
house/cheese-safe (cheese-safe)
  x -0.5..0.5  y 0..0.9  z -0.3..0.3
house/flour-sacks (flour)
  x -0.28..0.28  y 0..0.46  z -0.28..0.28
house/crate (onions)
  x -0.28..0.28  y 0..0.42  z -0.28..0.28
house/step-stool (ladder)
  x -0.25..0.25  y 0..0.4  z 0..0.25
  x -0.25..0.25  y 0..0.8  z -0.25..0
```

</details>

## Boiler room

Fire light, the rest in shade, brick. Landmark: the glowing boiler. **Furniture frozen 2026-12-22.**

| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |
| --- | --- | --- | --- |
| `house/boiler` (large) | 1.5 x 2.6 x 1.5 | `boiler` (12.7, -2.88, 3.5), 0° | Hiding spot under it: 0.42 m high at least, open all round between the legs, lit by the embers. The fire door is on -z. |
| `house/coal-bin` (large) | 1.4 x 0.6 x 0.9 | `coal` (10.55, -2.88, 1), 90° | A step on the way to the pipe: coal roughly flat at 0.60 m. |
| `house/crate` (small) | 0.56 x 0.42 x 0.56 | `coal-step` (10.4, -2.88, 2.1), 0° | Solid, flat lid. A step for mice. |
| `house/pipe` (large) | 2.4 x 1.02 x 0.34 | `pipe` (12.3, -2.88, 0.25), 0° | Mice walk along its top (1.02 m), cheese lies on it: flat walkway 0.34 m wide. |
| `house/laundry-heap` (small) | 1.1 x 0.1 x 1 | `laundry` (14.45, -2.88, 0.55), 0° | Mice land here from the laundry chute. Soft look, 0.10 m high. |
| `house/sheet` (large) | 1.9 x 1.85 x 0.06 | `sheet-1` (15.3, -2.88, 3.4), 90° | A mouse runs under it (free up to 0.45 m) and only its feet are seen. Not see-through. |
| `house/sheet-short` (large) | 1.7 x 1.85 x 0.06 | `sheet-2` (16.1, -2.88, 4.6), 90° | A mouse runs under it (free up to 0.45 m) and only its feet are seen. Not see-through. |
| `house/workbench` (large) | 1.8 x 0.82 x 0.6 | `workbench` (14.8, -2.88, 6.6), 180° | Hiding spot under it, open all round. |
| `house/wood-pile` (large) | 1.8 x 0.86 x 0.7 | `wood-pile` (10.4, -2.88, 5.4), 90° | Solid. Hiding spot beside it. |
| `house/jam-shelves` (large) | 1.8 x 1.8 x 0.42 | `jam-shelf` (10.3, -2.88, 8.7), 90° | Closed back (-z). Jars on the lowest board are real props: leave room for them. |

Reused: `flat/washer`, props (mug, slipper, jar).

<details><summary>Collision boxes in the piece's own frame</summary>

```
house/boiler (boiler)
  x -0.75..0.75  y 0.42..1.7  z -0.75..0.75
  x -0.75..-0.59  y 0..0.42  z -0.75..-0.59
  x 0.59..0.75  y 0..0.42  z -0.75..-0.59
  x -0.75..-0.59  y 0..0.42  z 0.59..0.75
  x 0.59..0.75  y 0..0.42  z 0.59..0.75
  x -0.2..0.2  y 1.7..2.6  z -0.2..0.2
house/coal-bin (coal)
  x -0.7..0.7  y 0..0.6  z -0.45..0.45
house/crate (coal-step)
  x -0.28..0.28  y 0..0.42  z -0.28..0.28
house/pipe (pipe)
  x -1.2..1.2  y 0.86..1.02  z -0.17..0.17
  x -1.2..-1.1  y 0..0.86  z -0.06..0.06
  x 1.1..1.2  y 0..0.86  z -0.06..0.06
house/laundry-heap (laundry)
  x -0.55..0.55  y 0..0.1  z -0.5..0.5
house/sheet (sheet-1)
  x -0.9..0.9  y 0.45..1.75  z -0.02..0.02
  x -0.95..-0.9  y 0..1.85  z -0.03..0.03
  x 0.9..0.95  y 0..1.85  z -0.03..0.03
house/sheet-short (sheet-2)
  x -0.8..0.8  y 0.45..1.75  z -0.02..0.02
  x -0.85..-0.8  y 0..1.85  z -0.03..0.03
  x 0.8..0.85  y 0..1.85  z -0.03..0.03
house/workbench (workbench)
  x -0.9..0.9  y 0.42..0.82  z -0.3..0.3
  x -0.9..-0.82  y 0..0.42  z -0.3..-0.22
  x 0.82..0.9  y 0..0.42  z -0.3..-0.22
  x -0.9..-0.82  y 0..0.42  z 0.22..0.3
  x 0.82..0.9  y 0..0.42  z 0.22..0.3
house/wood-pile (wood-pile)
  x -0.9..0.9  y 0..0.46  z -0.35..0.35
  x -0.5..0.5  y 0.46..0.86  z -0.35..0.35
house/jam-shelves (jam-shelf)
  x -0.9..0.9  y 0.42..0.46  z -0.2..0.2
  x -0.3..0.9  y 0.88..0.92  z -0.2..0.2
  x -0.9..0.3  y 1.34..1.38  z -0.2..0.2
  x -0.9..0.9  y 1.76..1.8  z -0.2..0.2
  x -0.9..-0.86  y 0..1.8  z -0.2..-0.16
  x -0.9..-0.86  y 0..1.8  z 0.16..0.2
  x 0.86..0.9  y 0..1.8  z -0.2..-0.16
  x 0.86..0.9  y 0..1.8  z 0.16..0.2
  x -0.9..0.9  y 0..1.8  z -0.22..-0.2
```

</details>

## Vault (cellar)

Cold blue, stone, round shadows. Landmark: the giant cask. **Furniture frozen 2026-12-22.**

| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |
| --- | --- | --- | --- |
| `house/giant-cask` (large) | 1.9 x 1.65 x 1.3 | `cask` (8.6, -2.88, 12), 0° | Hiding spot under it, 0.42 m high at least, open all round between the cradle's feet. |
| `house/barrel` (large) | 0.72 x 0.85 x 0.72 | `barrel-1` (6.6, -2.88, 10.45), 0°<br>`barrel-2` (7.5, -2.88, 10.45), 0° | Solid. Hiding spot between the two. |
| `house/wine-rack` (large) | 2 x 1.8 x 0.44 | `wine-rack` (5.32, -2.88, 11.6), 90° | Closed back (-z). Boards at 0.46, 0.92 and 1.38 m; the lowest is a hiding place, so keep x -0.4 to 0.6 free on it. |
| `house/root-bin` (large) | 1.2 x 0.5 x 0.6 | `roots` (10.6, -2.88, 13.25), 180° | Solid. Hiding spot behind it. |
| `house/crate` (small) | 0.56 x 0.42 x 0.56 | `vault-crate` (10.6, -2.88, 10.45), 0°<br>`nook-crate` (12.85, -2.88, 13.95), 0° | Solid, flat lid. A step for mice. |

Reused: props (jar, mug).

<details><summary>Collision boxes in the piece's own frame</summary>

```
house/giant-cask (cask)
  x -0.95..0.95  y 0.42..1.65  z -0.65..0.65
  x -0.95..-0.75  y 0..0.42  z -0.65..-0.45
  x 0.75..0.95  y 0..0.42  z -0.65..-0.45
  x -0.95..-0.75  y 0..0.42  z 0.45..0.65
  x 0.75..0.95  y 0..0.42  z 0.45..0.65
house/barrel (barrel-1, barrel-2)
  x -0.36..0.36  y 0..0.85  z -0.36..0.36
house/wine-rack (wine-rack)
  x -1..1  y 0.42..0.46  z -0.21..0.21
  x -0.4..1  y 0.88..0.92  z -0.21..0.21
  x -1..0.4  y 1.34..1.38  z -0.21..0.21
  x -1..1  y 1.76..1.8  z -0.21..0.21
  x -1..-0.96  y 0..1.8  z -0.21..-0.17
  x -1..-0.96  y 0..1.8  z 0.17..0.21
  x 0.96..1  y 0..1.8  z -0.21..-0.17
  x 0.96..1  y 0..1.8  z 0.17..0.21
  x -1..1  y 0..1.8  z -0.23..-0.21
house/root-bin (roots)
  x -0.6..0.6  y 0..0.5  z -0.3..0.3
house/crate (vault-crate, nook-crate)
  x -0.28..0.28  y 0..0.42  z -0.28..0.28
```

</details>

## Landing

Soft sand, nearly empty, a risky crossing. Landmark: the linen cupboard. Not frozen yet.

| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |
| --- | --- | --- | --- |
| `house/linen-cupboard` (large) | 1.4 x 2 x 0.5 | `linen` (11.4, 2.88, 6.31), 0° | Solid. Hiding spot beside it. |
| `house/crate` (small) | 0.56 x 0.42 x 0.56 | `landing-chest` (7.4, 2.88, 6.5), 0° | Solid, flat lid. A step for mice. |

Reused: `flat/bench`, `flat/plant`, props (slipper, mug, book, cactus).

<details><summary>Collision boxes in the piece's own frame</summary>

```
house/linen-cupboard (linen)
  x -0.7..0.7  y 0..2  z -0.25..0.25
house/crate (landing-chest)
  x -0.28..0.28  y 0..0.42  z -0.28..0.28
```

</details>

## Bedroom

Moonlight, deep blue. Landmark: the four-poster. Not frozen yet.

| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |
| --- | --- | --- | --- |
| `house/four-poster` (large) | 2 x 2.16 x 2.2 | `bed` (4, 2.88, 1.15), 0° | Hiding spot under it: 0.42 m high at least, open on three sides. Cheese lies on the blanket (0.62 m), so keep its middle flat. The head is on -z. |
| `house/nightstand` (small) | 0.48 x 0.55 x 0.4 | `night-l` (2.7, 2.88, 0.25), 0°<br>`night-r` (5.3, 2.88, 0.25), 0° | Solid, flat top. |
| `house/bed-chest` (small) | 1.2 x 0.36 x 0.44 | `bed-step` (4, 2.88, 2.65), 0° | The step up to the bed: flat top at 0.36 m. |
| `house/screen` (large) | 1.24 x 1.5 x 0.6 | `screen` (1.3, 2.88, 1), 0° | Three leaves down to the floor, a hiding spot behind it (-z side). |
| `house/vanity` (large) | 1.2 x 0.76 x 0.5 | `vanity` (6.65, 2.88, 2.6), 270° | Hiding spot under it, open at the front. |
| `house/pouf` (small) | 0.4 x 0.42 x 0.4 | `vanity-stool` (6.1, 2.88, 3), 0° | Solid. |

Reused: `flat/wardrobe`, props (slipper, book, mug, cactus).

<details><summary>Collision boxes in the piece's own frame</summary>

```
house/four-poster (bed)
  x -1..1  y 0.42..0.62  z -1.1..1.1
  x -1..1  y 0.62..1.25  z -1.1..-1.02
  x -0.8..-0.1  y 0.62..0.76  z -1..-0.6
  x 0.1..0.8  y 0.62..0.76  z -1..-0.6
  x -1..1  y 2.1..2.16  z -1.1..1.1
  x -1..-0.92  y 0..2.1  z -1.1..-1.02
  x -1..-0.92  y 0..2.1  z 1.02..1.1
  x 0.92..1  y 0..2.1  z -1.1..-1.02
  x 0.92..1  y 0..2.1  z 1.02..1.1
house/nightstand (night-l, night-r)
  x -0.24..0.24  y 0..0.55  z -0.2..0.2
house/bed-chest (bed-step)
  x -0.6..0.6  y 0..0.36  z -0.22..0.22
house/screen (screen)
  x -0.9..-0.86  y 0..1.5  z -0.2..0.4
  x -0.86..0.3  y 0..1.5  z -0.2..-0.16
  x 0.3..0.34  y 0..1.5  z -0.2..0.4
house/vanity (vanity)
  x -0.6..0.6  y 0.71..0.76  z -0.25..0.25
  x -0.6..-0.54  y 0..0.71  z -0.25..-0.19
  x 0.54..0.6  y 0..0.71  z -0.25..-0.19
  x -0.6..-0.54  y 0..0.71  z 0.19..0.25
  x 0.54..0.6  y 0..0.71  z 0.19..0.25
house/pouf (vanity-stool)
  x -0.2..0.2  y 0..0.42  z -0.2..0.2
```

</details>

## Nursery

Sunny yellow, toy colours. Landmark: the dollhouse. Not frozen yet.

| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |
| --- | --- | --- | --- |
| `house/dollhouse` (large) | 2 x 1.4 x 0.8 | `dollhouse` (9.6, 2.88, 0.5), 0° | Mice live in it. Open front (+z), doors in both sides at the first floor, floors at 0.46 and 0.92 m, cheese on the upper one. Furnish it only flat against the back wall. |
| `house/block-castle` (large) | 1.8 x 0.46 x 0.6 | `castle` (11.6, 2.88, 3.6), 0° | Steps of 0.12 m that a mouse with cheese walks up; a hiding spot under the bridge at the right (+x) end. |
| `house/play-table` (large) | 1 x 0.46 x 0.8 | `play-table` (8.4, 2.88, 3.2), 0° | Mice run under it. |
| `house/toy-box` (large) | 0.9 x 0.5 x 0.7 | `toy-box` (12.5, 2.88, 5.5), 180° | Solid. Hiding spot beside it. |
| `house/cot` (large) | 1.4 x 0.6 x 0.8 | `cot` (7.55, 2.88, 1), 90° | Hiding spot under it, open all round. |

Reused: props (book, mug, slipper, cactus).

<details><summary>Collision boxes in the piece's own frame</summary>

```
house/dollhouse (dollhouse)
  x -1..1  y 0..1.4  z -0.4..-0.28
  x -1..-0.96  y 0.42..1.4  z -0.36..0.4
  x 0.96..1  y 0.42..1.4  z -0.36..0.4
  x -0.03..0.03  y 0..1.36  z -0.36..0.02
  x -0.45..1  y 0.42..0.46  z -0.36..0.4
  x -1..0.45  y 0.88..0.92  z -0.36..0.4
  x -1..1  y 1.36..1.4  z -0.4..0.4
house/block-castle (castle)
  x -0.9..-0.6  y 0..0.12  z -0.3..0.3
  x -0.6..-0.3  y 0..0.24  z -0.3..0.3
  x -0.3..0  y 0..0.36  z -0.3..0.3
  x 0..0.3  y 0..0.46  z -0.3..0.3
  x 0.3..0.9  y 0.42..0.46  z -0.3..0.3
  x 0.8..0.9  y 0..0.42  z -0.3..0.3
house/play-table (play-table)
  x -0.5..0.5  y 0.42..0.46  z -0.4..0.4
  x -0.5..-0.44  y 0..0.42  z -0.4..-0.34
  x 0.44..0.5  y 0..0.42  z -0.4..-0.34
  x -0.5..-0.44  y 0..0.42  z 0.34..0.4
  x 0.44..0.5  y 0..0.42  z 0.34..0.4
house/toy-box (toy-box)
  x -0.45..0.45  y 0..0.5  z -0.35..0.35
house/cot (cot)
  x -0.7..0.7  y 0.42..0.6  z -0.4..0.4
  x -0.7..-0.64  y 0..0.42  z -0.4..-0.34
  x 0.64..0.7  y 0..0.42  z -0.4..-0.34
  x -0.7..-0.64  y 0..0.42  z 0.34..0.4
  x 0.64..0.7  y 0..0.42  z 0.34..0.4
```

</details>

## Bathroom

Cold white and pale blue, no shade to hide in. Landmark: the bath. Not frozen yet.

| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |
| --- | --- | --- | --- |
| `house/bath` (large) | 1.8 x 0.55 x 0.84 | `bath` (16, 2.88, 2.9), 0° | A mouse lies low inside it: inner floor at 0.12 m, rim at 0.55 m. Keep the inside empty. |
| `house/step-low` (small) | 0.5 x 0.28 x 0.35 | `bath-step` (14.75, 2.88, 2.9), 270° | Solid steps, flat treads. |
| `house/washstand` (large) | 1 x 0.8 x 0.5 | `basin` (17.7, 2.88, 4.9), 270° | Hiding spot under it, open at the front and sides. |
| `house/hamper` (small) | 0.56 x 0.6 x 0.56 | `hamper` (17.6, 2.88, 0.4), 0° | Solid. Hiding spot beside it. |
| `house/towel-rack` (large) | 1.2 x 1.85 x 0.06 | `towels` (13.9, 2.88, 5), 90° | A mouse runs under the towel (free up to 0.45 m). Not see-through. |
| `house/wc` (large) | 0.4 x 0.85 x 0.6 | `wc` (16.4, 2.88, 0.35), 0° | Solid. |

Reused: props (slipper, mug, jar, cactus).

<details><summary>Collision boxes in the piece's own frame</summary>

```
house/bath (bath)
  x -0.9..0.9  y 0..0.12  z -0.42..0.42
  x -0.9..0.9  y 0.12..0.55  z -0.42..-0.34
  x -0.9..0.9  y 0.12..0.55  z 0.34..0.42
  x -0.9..-0.82  y 0.12..0.55  z -0.34..0.34
  x 0.82..0.9  y 0.12..0.55  z -0.34..0.34
house/step-low (bath-step)
  x -0.25..0.25  y 0..0.28  z -0.18..0.18
house/washstand (basin)
  x -0.5..0.5  y 0.42..0.8  z -0.25..0.25
  x -0.5..-0.43  y 0..0.42  z -0.25..-0.18
  x 0.43..0.5  y 0..0.42  z -0.25..-0.18
  x -0.5..-0.43  y 0..0.42  z 0.18..0.25
  x 0.43..0.5  y 0..0.42  z 0.18..0.25
house/hamper (hamper)
  x -0.28..0.28  y 0..0.6  z -0.28..0.28
house/towel-rack (towels)
  x -0.55..0.55  y 0.45..1.75  z -0.02..0.02
  x -0.6..-0.55  y 0..1.85  z -0.03..0.03
  x 0.55..0.6  y 0..1.85  z -0.03..0.03
house/wc (wc)
  x -0.2..0.2  y 0..0.42  z -0.3..0.3
  x -0.2..0.2  y 0.42..0.85  z -0.3..-0.1
```

</details>

## Library

Half dark, green lamp. Landmark: the bookcases and the globe. Not frozen yet.

| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |
| --- | --- | --- | --- |
| `house/globe` (large) | 0.8 x 1.3 x 0.8 | `globe` (3.2, 2.88, 8), 0° | Hiding spot under its stand, 0.42 m high at least. |
| `house/desk` (large) | 1.5 x 0.77 x 0.7 | `desk` (0.45, 2.88, 7.2), 90° | Hiding spot under it; cheese on its flat top (0.77 m). |
| `house/book-steps` (small) | 0.6 x 0.36 x 0.75 | `folios` (5.6, 2.88, 8.5), 180° | Three flat steps of 0.12 m that the cat and a mouse with cheese walk up. |

Reused: `flat/bookcase`, `flat/stool`, props (book, mug).

<details><summary>Collision boxes in the piece's own frame</summary>

```
house/globe (globe)
  x -0.4..0.4  y 0.44..0.5  z -0.4..0.4
  x -0.4..-0.34  y 0..0.44  z -0.4..-0.34
  x 0.34..0.4  y 0..0.44  z -0.4..-0.34
  x -0.4..-0.34  y 0..0.44  z 0.34..0.4
  x 0.34..0.4  y 0..0.44  z 0.34..0.4
  x -0.36..0.36  y 0.5..1.3  z -0.36..0.36
house/desk (desk)
  x -0.75..0.75  y 0.72..0.77  z -0.35..0.35
  x -0.75..-0.69  y 0..0.72  z -0.35..-0.29
  x 0.69..0.75  y 0..0.72  z -0.35..-0.29
  x -0.75..-0.69  y 0..0.72  z 0.29..0.35
  x 0.69..0.75  y 0..0.72  z 0.29..0.35
house/book-steps (folios)
  x -0.3..0.3  y 0..0.12  z 0.13..0.38
  x -0.3..0.3  y 0..0.24  z -0.12..0.13
  x -0.3..0.3  y 0..0.36  z -0.37..-0.12
```

</details>

## Attic

Dusty rays, copper. Landmark: the model aeroplane. Not frozen yet.

| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |
| --- | --- | --- | --- |
| `house/model-plane` (large) | 3.2 x 0.95 x 2.6 | `plane` (13.6, 5.76, 6.6), 90° | Mice walk on the wings (0.58 m) and the body (0.95 m); cheese lies on the body. Hiding spot under it, open between the trestles. |
| `house/chimney` (large) | 1.2 x 2.5 x 1.2 | `chimney-stack` (9, 5.76, 6.3), 0° | Solid. |
| `house/trunk` (large) | 1.1 x 0.5 x 0.64 | `trunk-1` (4.2, 5.76, 6), 0°<br>`trunk-2` (5.6, 5.76, 6.9), 90° | Solid. Cheese lies on a flat lid (0.50 m); hiding spot between the two. |
| `house/suitcases` (large) | 0.7 x 0.9 x 0.9 | `suitcases` (2, 5.76, 6.6), 90° | Solid steps. Hiding spot behind them. |
| `house/rolled-carpets` (large) | 2 x 0.4 x 1.2 | `carpets` (10.7, 5.76, 9.5), 0° | Two rolls with a free lane of 0.45 m between them: a hiding spot. |
| `house/crate-stack` (large) | 0.8 x 0.92 x 0.8 | `crates` (16.6, 5.76, 5.4), 0° | Solid, flat lids. Hiding spot behind it. |
| `house/tailor-dummy` (large) | 0.4 x 1.5 x 0.4 | `dummy` (7, 5.76, 5.6), 0° | Thin stand; does not hide a mouse. |

Reused: `flat/wardrobe`, `flat/coffee-table`, props (book, slipper, jar, mug, cactus).

<details><summary>Collision boxes in the piece's own frame</summary>

```
house/model-plane (plane)
  x -0.25..0.25  y 0.5..0.95  z -1.3..1.3
  x -1.6..-0.25  y 0.5..0.58  z -0.35..0.35
  x 0.25..1.6  y 0.5..0.58  z -0.35..0.35
  x -0.12..0.12  y 0..0.5  z -1..-0.9
  x -0.12..0.12  y 0..0.5  z 0.9..1
house/chimney (chimney-stack)
  x -0.6..0.6  y 0..2.5  z -0.6..0.6
house/trunk (trunk-1, trunk-2)
  x -0.55..0.55  y 0..0.5  z -0.32..0.32
house/suitcases (suitcases)
  x -0.35..0.35  y 0..0.3  z 0.15..0.45
  x -0.35..0.35  y 0..0.6  z -0.15..0.15
  x -0.35..0.35  y 0..0.9  z -0.45..-0.15
house/rolled-carpets (carpets)
  x -1..1  y 0..0.4  z 0.1..0.45
  x -1..1  y 0..0.4  z -0.75..-0.35
house/crate-stack (crates)
  x -0.4..0.4  y 0..0.46  z -0.4..0.4
  x -0.4..0.1  y 0.46..0.92  z -0.4..0.4
house/tailor-dummy (dummy)
  x -0.2..0.2  y 0..0.06  z -0.2..0.2
  x -0.03..0.03  y 0.06..0.8  z -0.03..0.03
  x -0.2..0.2  y 0.8..1.5  z -0.15..0.15
```

</details>
