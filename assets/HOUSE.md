# The house: asset list

Generated from the map by `npm run house:assets`; do not edit by hand. Frame, naming, LODs and materials are as in
[README.md](README.md): metres, origin at the bottom centre, the front faces +Z at yaw 0. The collision boxes are the truth: a visible
surface stays within 1 cm of them, and no part of the model reaches into a space the notes keep free.

- **Look:** the retro flat's (teal, cream, red, warm wood), with each area's own light and accent.
- **Budget:** large pieces up to 700 KB, small ones up to 200 KB; aim for 200 KB and 40 KB. An area should stay below 1.5 MB with its shell.
- **Mouse size:** 0.36 m high, 0.32 m wide. It needs 0.42 m of free height and jumps 0.70 m.
- **See it in the game:** `DEV_MAP=house:all npm run dev` (or a variant from `src/shared/maps/house-variants.ts`, for example `house:cellar`), then `/?walk=mouse`; the Boxes button shows the collision.
- **Frozen** areas do not change without a message to their artist. Room shells (floors, walls, stairs, railings) are frozen for all areas since 2026-12-23. Changed after that, on 2026-12-23: outer walls beside the stair wells reach 0.14 m further, to close a gap between the storeys (walls of the stair hall, pantry, boiler room, vault, landing, library and attic).
- **Shells:** a round opens some rooms and locks the rest, so every room has its own shell, the same in every round. What changes between rounds are separate pieces: locked doors, boards on mouse holes, lids on floor holes. Its origin is in the Origin column: the middle of the room at floor height for floors, walls, railings, chimneys, chutes and attic-shut, the bottom centre for stairs and cellar-shut.

## Lids

A lid closes a hole in a floor and in the ceiling below it when the way through is not part of the round: old boards, nailed down, seen from above and from below.

| Asset | Size x, y, z (m) |
| --- | --- |
| `house/lid-attic` | 5 x 0.14 x 1.1 |
| `house/lid-cellar` | 6 x 0.14 x 1.4 |
| `house/lid-pantry` | 1 x 0.14 x 6 |
| `house/lid-shaft` | 0.44 x 0.14 x 0.45 |

## Home of the mice

`house/mouse-home` (small, 0.41 x 0.70 m) hangs on the wall at both home holes of a round, where mice bring the cheese. The map finds the wall next to the hole (`mouseHome` in `src/shared/maps/house.ts`). It is art only and has no collision boxes, so below 0.36 m it stays within 5 cm of the wall, apart from the flat doormat.

## What puts out the lights

`house/light-cord` (0.21 m wide, up to 1.51 m) hangs in every room and `house/fuse-box` (0.75 m wide, pipes up to the ceiling) in the hall or on the landing, at the places in `src/shared/maps/house-lights.ts`; they are meant for evening rounds only, and by day nothing hangs there. The origin is on the wall at floor height, +z into the room. They have no collision boxes and stay within 12 cm of the wall. Each is two parts with two LODs and one material, `nooks/paint`: `switch` with `pull`, which moves down 6 cm, and `box` with `lever`, which stands at its own pivot and turns by -180 degrees about z from on (up) to off (down), past the side away from the box. `test/client/house-art.test.ts` checks it.

## What the shop sells

The shop's things (`assets/blender/gadgets.py`, OpenSpec room-economy) stand nowhere on the map; the game places them. `house/mousetrap` has the parts `base`, `hoop` and `pedal`: the origin is on the floor under the hinge, +z is the side it snaps to, and the model is armed; the hoop turns by 180 degrees about x to snapped. `house/popper` has `tube`, `lid` and `confetti`: the origin is the middle of its round foot, 6.5 cm over the floor in every pose, and `confetti` stays hidden until it pops. `src/client/scene/gadgets.ts` holds the poses, `test/client/gadgets.test.ts` checks them.

## The cage and the net gun

`assets/blender/cage_gun.py` makes them; the game places them. `house/mouse-cage` stands within a circle of 0.5 m and is 1.43 m high, its door faces +z. Its parts are `base`, `door`, which stands at its hinge and turns outwards about y, and `lock`, a fish that turns about its middle. `src/client/scene/cage-pose.ts` holds the turns and the seats for nine mice. `house/netgun` has the paw at its origin and blows to +z: `body` and the packed nets `net_1` and `net_2`. `house/gun-net` is the net in flight, with its origin in the middle of the rim, and `house/net-cover` the net over a mouse, on the floor; both have one part, `net`. `test/client/cage-gun.test.ts` checks them.

## Things nobody can touch

`house/life-<room>` (class life: 12000 and 3000 triangles, 700 KB, one sheet of pictures) makes a room look lived in: pictures, washing on a line, papers, the goods on a shelf. One model per room without collision boxes, listed in `src/shared/maps/house-dressing.ts`; its origin is the room's corner with the smallest x and z at floor height, its axes are the map's. Every part is on a wall (within 12 cm, above 1.05 m within 22 cm), 2 m over any place to stand, inside a solid piece or on one too high to reach, or drawn on the floor less than 1 cm high, and never in a doorway or a mouse hole. `test/client/house-dressing.test.ts` checks it; the few things allowed closer, each with its reason, are in its table `ALLOWED`. Nothing in it may look like something a mouse turns into. Rooms so far: pantry, hall, living, kitchen, boiler, vault, garden, landing, library, bedroom, nursery, bathroom, stairs, attic.

## Living room

The flat's living room; its furniture has its models already. Furniture not frozen yet.


Reused: `flat/sofa`, `flat/wall-shelf`, `flat/coffee-table`, `flat/armchair`, `flat/tv-stand`, `flat/tv`, `flat/bookcase`, `flat/plant`, props (book, cactus, mug, slipper).

### Shell of the living room

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-living` | 8 x 0.14 x 6 | (4, 0, 3) | The floor of the room, with its holes for stairs and shafts. |
| `house/walls-living` | 8 x 2.74 x 6.1 | (4, 0, 3) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |
| `house/chimney-living` | 0.49 x 2.6 x 0.55 | (4, 0, 3) | The chimney breast; its mouth at the foot is 0.42 m high. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-living
  x -4..4  y -0.14..0  z -3..3
house/walls-living
  x -4..-3.95  y 2.6..2.74  z -3..3
  x -3.51..4  y 2.6..2.74  z -3..3
  x -3.95..-3.51  y 2.6..2.74  z -3..2.5
  x -3.95..-3.51  y 2.6..2.74  z 2.95..3
  x -4..4  y 0..2.6  z -3.1..-3
  x -4..-3.95  y 0..2.6  z -3..-2.5
  x -4..-3.95  y 2.1..2.6  z -2.5..-1.5
  x -4..-3.95  y 0..2.6  z -1.5..1.45
  x -4..-3.95  y 0.42..2.6  z 1.45..1.87
  x -4..-3.95  y 0..2.6  z 1.87..3
  x 3.95..4  y 0..2.6  z -3..-2.2
  x 3.95..4  y 2.1..2.6  z -2.2..-1.2
  x 3.95..4  y 0..2.6  z -1.2..0.3
  x 3.95..4  y 0.42..2.6  z 0.3..0.72
  x 3.95..4  y 0..2.6  z 0.72..3
  x -4..-1  y 0..2.6  z 2.95..3
  x -1..0  y 2.1..2.6  z 2.95..3
  x 0..4  y 0..2.6  z 2.95..3
house/chimney-living
  x -3.51..-3.46  y 0..2.6  z 2.45..3
  x -3.95..-3.51  y 0.42..2.6  z 2.45..2.5
window panes in the south wall (glass; the collision box of the wall goes on behind them)
  x -1.83..-1.32  y 0.98..1.73
  x -1.83..-1.32  y 1.77..2.29
  x -1.27..-0.43  y 0.98..1.73
  x -1.27..-0.43  y 1.77..2.29
  x -0.38..0.13  y 0.98..1.73
  x -0.38..0.13  y 1.77..2.29
```

</details>

## Kitchen

The flat's kitchen; its furniture has its models already. Furniture not frozen yet.


Reused: `flat/counter`, `flat/stove`, `flat/counter-short`, `flat/wall-cabinets`, `flat/fridge`, `flat/stool`, `flat/kitchen-table`, `flat/chair`, `flat/bin`, props (mug, jar, cactus).

### Shell of the kitchen

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-kitchen` | 6 x 0.14 x 6 | (11, 0, 3) | The floor of the room, with its holes for stairs and shafts. |
| `house/walls-kitchen` | 6 x 2.74 x 6.1 | (11, 0, 3) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-kitchen
  x -3..3  y -0.14..0  z -3..3
house/walls-kitchen
  x -3..3  y 2.6..2.74  z -3..3
  x -3..3  y 0..2.6  z -3.1..-3
  x -3..-2.95  y 0..2.6  z -3..-2.2
  x -3..-2.95  y 2.1..2.6  z -2.2..-1.2
  x -3..-2.95  y 0..2.6  z -1.2..0.3
  x -3..-2.95  y 0.42..2.6  z 0.3..0.72
  x -3..-2.95  y 0..2.6  z 0.72..3
  x -3..-2.84  y 0..2.6  z 2.95..3
  x -2.84..-2.42  y 0.42..2.6  z 2.95..3
  x -2.42..-1  y 0..2.6  z 2.95..3
  x -1..0  y 2.1..2.6  z 2.95..3
  x 0..3  y 0..2.6  z 2.95..3
  x 2.95..3  y 0..2.6  z -3..1.4
  x 2.95..3  y 2.1..2.6  z 1.4..2.4
  x 2.95..3  y 0..2.6  z 2.4..3
window panes in the south wall (glass; the collision box of the wall goes on behind them)
  x -1.06..-0.55  y 0.98..1.73
  x -1.06..-0.55  y 1.77..2.29
  x -0.5..0.34  y 0.98..1.73
  x -0.5..0.34  y 1.77..2.29
  x 0.39..0.9  y 0.98..1.73
  x 0.39..0.9  y 1.77..2.29
```

</details>

## Hall and locked doors

The flat's hall. The locked doors appear in every area, so they belong to the first delivery. **Furniture frozen 2026-12-22.**

| Asset | Size x, y, z (m) | Places: position, yaw | Mouse access |
| --- | --- | --- | --- |
| `house/settle-short` (large) | 0.8 x 0.52 x 0.5 | `hall-settle` (2.5, 0, 6.36), 0° | The short sister of the gallery settle; a hiding spot under it, open on the long sides. |
| `house/door-locked` (large) | 1 x 2.1 x 0.18 | every doorway that is shut in the round | Shuts a doorway that is not part of the round. Locked at first sight from both sides: two boards nailed across, a big padlock. No gap at the floor, or mice try to get under. |
| `house/gate-locked` (large) | 2 x 2.1 x 0.18 | every doorway that is shut in the round | The same for the 2 m archways: two leaves. |
| `house/hole-locked` (small) | 0.42 x 0.42 x 0.08 | every mouse hole that is shut in the round | Shuts a mouse hole: a small board nailed over it, plain to see from both sides. |

Reused: `flat/shoe-rack`, `flat/wardrobe`, `flat/bench`, `flat/coat-stand`, `flat/tv-stand`, `flat/bookcase`, props (slipper, book, mug, cactus).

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
house/hole-locked (house/hole-locked)
  x -0.21..0.21  y 0..0.42  z -0.04..0.04
```

</details>

### Shell of the hall and locked doors

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-hall` | 14 x 0.14 x 4 | (7, 0, 8) | The floor of the room, with its holes for stairs and shafts. |
| `house/walls-hall` | 14 x 2.74 x 4.1 | (7, 0, 8) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-hall
  x -7..7  y -0.14..0  z -2..2
house/walls-hall
  x -7..7  y 2.6..2.74  z -2..2
  x -7..-2  y 0..2.6  z 2..2.1
  x -7..-6.95  y 0..2.6  z -2..-0.4
  x -7..-6.95  y 2.1..2.6  z -0.4..0.6
  x -7..-6.95  y 0..2.6  z 0.6..2
  x -7..-4  y 0..2.6  z -2..-1.95
  x -4..-3  y 2.1..2.6  z -2..-1.95
  x -3..1  y 0..2.6  z -2..-1.95
  x 1..1.16  y 0..2.6  z -2..-1.95
  x 1.16..1.58  y 0.42..2.6  z -2..-1.95
  x 1.58..3  y 0..2.6  z -2..-1.95
  x 3..4  y 2.1..2.6  z -2..-1.95
  x 4..7  y 0..2.6  z -2..-1.95
  x 6.95..7  y 0..2.6  z -2..-0.8
  x 6.95..7  y 2.1..2.6  z -0.8..0.2
  x 6.95..7  y 0..2.6  z 0.2..2
  x -2..1  y 0..2.6  z 1.95..2
  x 1..3  y 2.1..2.6  z 1.95..2
  x 3..5.9  y 0..2.6  z 1.95..2
  x 5.9..6.9  y 2.1..2.6  z 1.95..2
  x 6.9..7  y 0..2.6  z 1.95..2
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

### Shell of the stair hall

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-stairs` | 9 x 3.02 x 5 | (9.5, 0, 12.5) | The floor of the room and its gallery or balcony above, with the holes for stairs. |
| `house/walls-stairs` | 9.1 x 5.76 x 5.1 | (9.5, 0, 12.5) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |
| `house/stairs-main` | 6 x 2.88 x 1.4 | (9.5, 0, 14.3) | Every step 0.12 m, flat and full width: bodies walk on the boxes. |
| `house/rail-stairs` | 7.55 x 0.53 x 2.15 | (9.5, 0, 12.5) | Mice slip under it: free up to 0.42 m. Its end posts may reach the floor, 5 cm thick. |
| `house/cellar-shut` | 0.1 x 2.64 x 1.35 | (12.45, 0, 14.33) | Stands there instead of the stairs when the storey behind them is not part of the round. A locked door goes into its doorway. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-stairs
  x -4.5..-3  y -0.14..0  z -2.5..2.5
  x 3..4.5  y -0.14..0  z -2.5..2.5
  x -3..3  y -0.14..0  z -2.5..1.1
  x -4.5..4.5  y 2.6..2.88  z -2.5..-1
  x 3..4.5  y 2.6..2.88  z -1..2.5
house/walls-stairs
  x -4.5..4.5  y 5.48..5.62  z -2.5..2.5
  x -4.5..-1.5  y 0..2.88  z -2.5..-2.45
  x -1.5..0.5  y 2.1..2.88  z -2.5..-2.45
  x 0.5..3.4  y 0..2.88  z -2.5..-2.45
  x 3.4..4.4  y 2.1..2.88  z -2.5..-2.45
  x 4.4..4.5  y 0..2.88  z -2.5..-2.45
  x -4.55..-4.45  y 0..5.48  z -2.5..2.5
  x 4.45..4.55  y 0..5.48  z -2.5..2.5
  x -4.5..4.5  y -0.14..5.48  z 2.5..2.6
  x -4.5..-2.5  y 2.88..5.48  z -2.5..-2.45
  x -2.5..-1.9  y 2.88..5.48  z -2.5..-2.45
  x -1.9..0.1  y 4.98..5.48  z -2.5..-2.45
  x 0.1..0.6  y 2.88..5.48  z -2.5..-2.45
  x 0.6..1.6  y 4.98..5.48  z -2.5..-2.45
  x 1.6..4.5  y 2.88..5.48  z -2.5..-2.45
house/stairs-main
  x -3..-2.8  y 0..0.12  z -0.7..0.7
  x -2.8..-2.6  y 0..0.24  z -0.7..0.7
  x -2.6..-2.4  y 0.12..0.36  z -0.7..0.7
  x -2.4..-2.2  y 0.24..0.48  z -0.7..0.7
  x -2.2..-1.7  y 0.36..0.6  z -0.7..0.7
  x -1.7..-1.5  y 0.48..0.72  z -0.7..0.7
  x -1.5..-1.3  y 0.6..0.84  z -0.7..0.7
  x -1.3..-1.1  y 0.72..0.96  z -0.7..0.7
  x -1.1..-0.9  y 0.84..1.08  z -0.7..0.7
  x -0.9..-0.4  y 0.96..1.2  z -0.7..0.7
  x -0.4..-0.2  y 1.08..1.32  z -0.7..0.7
  x -0.2..0  y 1.2..1.44  z -0.7..0.7
  x 0..0.2  y 1.32..1.56  z -0.7..0.7
  x 0.2..0.4  y 1.44..1.68  z -0.7..0.7
  x 0.4..0.9  y 1.56..1.8  z -0.7..0.7
  x 0.9..1.1  y 1.68..1.92  z -0.7..0.7
  x 1.1..1.3  y 1.8..2.04  z -0.7..0.7
  x 1.3..1.5  y 1.92..2.16  z -0.7..0.7
  x 1.5..1.7  y 2.04..2.28  z -0.7..0.7
  x 1.7..2.2  y 2.16..2.4  z -0.7..0.7
  x 2.2..2.4  y 2.28..2.52  z -0.7..0.7
  x 2.4..2.6  y 2.4..2.64  z -0.7..0.7
  x 2.6..2.8  y 2.52..2.76  z -0.7..0.7
  x 2.8..3  y 2.64..2.88  z -0.7..0.7
  x -2.6..-2.4  y 0..0.12  z -0.7..-0.65
  x -2.4..-2.2  y 0..0.24  z -0.7..-0.65
  x -2.2..-1.7  y 0..0.36  z -0.7..-0.65
  x -1.7..-1.5  y 0..0.48  z -0.7..-0.65
  x -1.5..-1.3  y 0..0.6  z -0.7..-0.65
  x -1.3..-1.1  y 0..0.72  z -0.7..-0.65
  x -1.1..-0.9  y 0..0.84  z -0.7..-0.65
  x -0.9..-0.4  y 0..0.96  z -0.7..-0.65
  x -0.4..-0.2  y 0..1.08  z -0.7..-0.65
  x -0.2..0  y 0..1.2  z -0.7..-0.65
  x 0..0.2  y 0..1.32  z -0.7..-0.65
  x 0.2..0.4  y 0..1.44  z -0.7..-0.65
  x 0.4..0.9  y 0..1.56  z -0.7..-0.65
  x 0.9..1.1  y 0..1.68  z -0.7..-0.65
  x 1.1..1.3  y 0..1.8  z -0.7..-0.65
  x 1.3..1.5  y 0..1.92  z -0.7..-0.65
  x 1.5..1.7  y 0..2.04  z -0.7..-0.65
  x 1.7..2.2  y 0.42..2.16  z -0.7..-0.65
  x 2.2..2.4  y 0..2.28  z -0.7..-0.65
  x 2.4..2.6  y 0..2.4  z -0.7..-0.65
  x 2.6..2.8  y 0..2.52  z -0.7..-0.65
  x 2.8..3  y 0..2.64  z -0.7..-0.65
house/rail-stairs
  x -4.5..-0.5  y 3.3..3.83  z -1.05..-1
  x -0.08..3  y 3.3..3.83  z -1.05..-1
  x 3..3.05  y 3.3..3.83  z -1..1.1
house/cellar-shut
  x -0.05..0.05  y 0..2.64  z -0.67..-0.47
  x -0.05..0.05  y 2.1..2.64  z -0.47..0.53
  x -0.05..0.05  y 0..2.64  z 0.53..0.68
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

### Shell of the winter garden (conservatory)

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-garden` | 4.5 x 3.02 x 10 | (-2.25, 0, 5) | The floor of the room and its gallery or balcony above, with the holes for stairs. |
| `house/walls-garden` | 4.6 x 5.62 x 10.2 | (-2.25, 0, 5) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |
| `house/stairs-iron` | 1 x 2.88 x 6 | (-4, 0, 5) | Every step 0.12 m, flat and full width: bodies walk on the boxes. |
| `house/rail-garden` | 3.5 x 0.53 x 0.05 | (-2.25, 0, 5) | Mice slip under it: free up to 0.42 m. Its end posts may reach the floor, 5 cm thick. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-garden
  x -2.25..2.25  y -0.14..0  z -5..5
  x -2.25..2.25  y 2.6..2.88  z 3..5
house/walls-garden
  x -2.25..2.25  y 5.48..5.62  z -5..5
  x 2.2..2.25  y 0..2.88  z -5..-4.5
  x 2.2..2.25  y 2.1..2.88  z -4.5..-3.5
  x 2.2..2.25  y 0..2.88  z -3.5..-0.55
  x 2.2..2.25  y 0.42..2.88  z -0.55..-0.13
  x 2.2..2.25  y 0..2.88  z -0.13..1
  x 2.2..2.25  y 0..2.88  z 1..2.6
  x 2.2..2.25  y 2.1..2.88  z 2.6..3.6
  x 2.2..2.25  y 0..2.88  z 3.6..5
  x -2.35..-2.25  y 0..5.48  z -5..5
  x -2.25..2.25  y 0..5.48  z -5.1..-5
  x -2.25..2.25  y 0..5.48  z 5..5.1
  x 2.2..2.25  y 2.88..5.48  z -5..1
  x 2.2..2.25  y 2.88..5.48  z 1..3.9
  x 2.2..2.25  y 4.98..5.48  z 3.9..4.9
  x 2.2..2.25  y 2.88..5.48  z 4.9..5
house/stairs-iron
  x -0.5..0.5  y 0..0.12  z -3..-2.8
  x -0.5..0.5  y 0.08..0.24  z -2.8..-2.6
  x -0.5..0.5  y 0.2..0.36  z -2.6..-2.4
  x -0.5..0.5  y 0.32..0.48  z -2.4..-2.2
  x -0.5..0.5  y 0.44..0.6  z -2.2..-1.7
  x -0.5..0.5  y 0.56..0.72  z -1.7..-1.5
  x -0.5..0.5  y 0.68..0.84  z -1.5..-1.3
  x -0.5..0.5  y 0.8..0.96  z -1.3..-1.1
  x -0.5..0.5  y 0.92..1.08  z -1.1..-0.9
  x -0.5..0.5  y 1.04..1.2  z -0.9..-0.4
  x -0.5..0.5  y 1.16..1.32  z -0.4..-0.2
  x -0.5..0.5  y 1.28..1.44  z -0.2..0
  x -0.5..0.5  y 1.4..1.56  z 0..0.2
  x -0.5..0.5  y 1.52..1.68  z 0.2..0.4
  x -0.5..0.5  y 1.64..1.8  z 0.4..0.9
  x -0.5..0.5  y 1.76..1.92  z 0.9..1.1
  x -0.5..0.5  y 1.88..2.04  z 1.1..1.3
  x -0.5..0.5  y 2..2.16  z 1.3..1.5
  x -0.5..0.5  y 2.12..2.28  z 1.5..1.7
  x -0.5..0.5  y 2.24..2.4  z 1.7..2.2
  x -0.5..0.5  y 2.36..2.52  z 2.2..2.4
  x -0.5..0.5  y 2.48..2.64  z 2.4..2.6
  x -0.5..0.5  y 2.6..2.76  z 2.6..2.8
  x -0.5..0.5  y 2.72..2.88  z 2.8..3
house/rail-garden
  x -1.25..2.25  y 3.3..3.83  z 3..3.05
window panes in the south wall (glass; the collision box of the wall goes on behind them)
  x -2.03..-1.52  y 0.98..1.73
  x -2.03..-1.52  y 1.77..2.29
  x -1.47..-0.63  y 0.98..1.73
  x -1.47..-0.63  y 1.77..2.29
  x -0.58..-0.07  y 0.98..1.73
  x -0.58..-0.07  y 1.77..2.29
  x 0.07..0.58  y 0.98..1.73
  x 0.07..0.58  y 1.77..2.29
  x 0.63..1.47  y 0.98..1.73
  x 0.63..1.47  y 1.77..2.29
  x 1.52..2.03  y 0.98..1.73
  x 1.52..2.03  y 1.77..2.29
  x -0.98..-0.47  y 3.86..4.61
  x -0.98..-0.47  y 4.65..5.17
  x -0.42..0.42  y 3.86..4.61
  x -0.42..0.42  y 4.65..5.17
  x 0.47..0.98  y 3.86..4.61
  x 0.47..0.98  y 4.65..5.17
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

### Shell of the pantry

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-pantry` | 4 x 0.14 x 10 | (16, 0, 5) | The floor of the room, with its holes for stairs and shafts. |
| `house/walls-pantry` | 4.1 x 2.88 x 10.2 | (16, 0, 5) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |
| `house/chute-pantry` | 0.49 x 2.6 x 0.54 | (16, 0, 5) | The laundry chute. |
| `house/rail-pantry` | 1.05 x 0.53 x 5.95 | (16, 0, 5) | Mice slip under it: free up to 0.42 m. Its end posts may reach the floor, 5 cm thick. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-pantry
  x -2..-1.95  y -0.14..0  z -5..5
  x -1.51..1  y -0.14..0  z -5..5
  x -1.95..-1.51  y -0.14..0  z -5..-4.95
  x -1.95..-1.51  y -0.14..0  z -4.51..5
  x 1..2  y -0.14..0  z -5..-2
  x 1..2  y -0.14..0  z 4..5
house/walls-pantry
  x -2..-1.95  y 2.6..2.74  z -5..5
  x -1.51..2  y 2.6..2.74  z -5..5
  x -1.95..-1.51  y 2.6..2.74  z -5..-4.95
  x -1.95..-1.51  y 2.6..2.74  z -4.51..5
  x -2..2  y 0..2.6  z -5.1..-5
  x 2..2.1  y -0.14..2.6  z -5..5
  x -2..2  y 0..2.6  z 5..5.1
  x -2..-1.95  y 0..2.6  z -5..-0.6
  x -2..-1.95  y 2.1..2.6  z -0.6..0.4
  x -2..-1.95  y 0..2.6  z 0.4..1
  x -2..-1.95  y 0..2.6  z 1..2.2
  x -2..-1.95  y 2.1..2.6  z 2.2..3.2
  x -2..-1.95  y 0..2.6  z 3.2..5
house/chute-pantry
  x -1.51..-1.46  y 0..2.6  z -5..-4.46
  x -1.95..-1.51  y 0..2.6  z -4.51..-4.46
house/rail-pantry
  x 0.95..1  y 0.42..0.95  z -2..3.9
  x 1..2  y 0.42..0.95  z -2.05..-2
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

### Shell of the boiler room

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-boiler` | 8 x 0.14 x 9 | (14, -2.88, 4.5) | The floor of the room, with its holes for stairs and shafts. |
| `house/walls-boiler` | 8.15 x 2.74 x 9.2 | (14, -2.88, 4.5) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |
| `house/chute-boiler` | 0.54 x 1.6 x 0.54 | (14, -2.88, 4.5) | The laundry chute. |
| `house/stairs-pantry` | 1 x 2.88 x 6 | (17.5, -2.88, 6) | Every step 0.12 m, flat and full width: bodies walk on the boxes. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-boiler
  x -4..4  y -0.14..0  z -4.5..2.5
  x 3..4  y -0.14..0  z 2.5..4.5
house/walls-boiler
  x -4..0.05  y 2.6..2.74  z -4.5..2.5
  x 0.49..3  y 2.6..2.74  z -4.5..2.5
  x 0.05..0.49  y 2.6..2.74  z -4.5..-4.45
  x 0.05..0.49  y 2.6..2.74  z -4.01..2.5
  x 3..4  y 2.6..2.74  z -4.5..-1.5
  x -4..4  y 0..2.6  z -4.6..-4.5
  x 4..4.1  y 0..2.74  z -4.5..4.5
  x -4.05..-3.95  y 0..2.6  z -4.5..2.5
  x -4..-3.7  y 0..2.6  z 2.45..2.5
  x -3.7..-2.7  y 2.1..2.6  z 2.45..2.5
  x -2.7..-0.95  y 0..2.6  z 2.45..2.5
  x -0.95..-0.53  y 0.42..2.6  z 2.45..2.5
  x -0.53..-0.43  y 0..2.6  z 2.45..2.5
  x -0.43..3  y 0..2.6  z 2.45..2.55
  x 2.9..3  y 0..2.74  z 2.5..4.5
  x 3..4  y 0..2.74  z 4.5..4.6
house/chute-boiler
  x 0.49..0.54  y 1..2.6  z -4.5..-3.96
  x 0..0.05  y 1..2.6  z -4.5..-3.96
  x 0.05..0.49  y 1..2.6  z -4.01..-3.96
house/stairs-pantry
  x -0.5..0.5  y 0..0.12  z -3..-2.8
  x -0.5..0.5  y 0..0.24  z -2.8..-2.6
  x -0.5..0.5  y 0..0.36  z -2.6..-2.4
  x -0.5..0.5  y 0..0.48  z -2.4..-2.2
  x -0.5..0.5  y 0..0.6  z -2.2..-1.7
  x -0.5..0.5  y 0..0.72  z -1.7..-1.5
  x -0.5..0.5  y 0..0.84  z -1.5..-1.3
  x -0.5..0.5  y 0..0.96  z -1.3..-1.1
  x -0.5..0.5  y 0..1.08  z -1.1..-0.9
  x -0.5..0.5  y 0..1.2  z -0.9..-0.4
  x -0.5..0.5  y 0..1.32  z -0.4..-0.2
  x -0.5..0.5  y 0..1.44  z -0.2..0
  x -0.5..0.5  y 0..1.56  z 0..0.2
  x -0.5..0.5  y 0..1.68  z 0.2..0.4
  x -0.5..0.5  y 0..1.8  z 0.4..0.9
  x -0.5..0.5  y 0..1.92  z 0.9..1.1
  x -0.5..0.5  y 0..2.04  z 1.1..1.3
  x -0.5..0.5  y 0..2.16  z 1.3..1.5
  x -0.5..0.5  y 0..2.28  z 1.5..1.7
  x -0.5..0.5  y 0..2.4  z 1.7..2.2
  x -0.5..0.5  y 0..2.52  z 2.2..2.4
  x -0.5..0.5  y 0..2.64  z 2.4..2.6
  x -0.5..0.5  y 0..2.76  z 2.6..2.8
  x -0.5..0.5  y 0..2.88  z 2.8..3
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

### Shell of the vault (cellar)

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-vault` | 9 x 0.14 x 8 | (9.5, -2.88, 11) | The floor of the room, with its holes for stairs and shafts. |
| `house/walls-vault` | 9.1 x 2.74 x 8.1 | (9.5, -2.88, 11) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |
| `house/stairs-cellar` | 6 x 2.88 x 1.4 | (9.5, -2.88, 14.3) | Every step 0.12 m, flat and full width: bodies walk on the boxes. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-vault
  x -4.5..4.5  y -0.14..0  z -1..4
  x 0.5..4.5  y -0.14..0  z -4..-1
house/walls-vault
  x -4.5..-3  y 2.6..2.74  z -1..4
  x 3..4.5  y 2.6..2.74  z -1..4
  x -3..3  y 2.6..2.74  z -1..2.6
  x 0.5..4.5  y 2.6..2.74  z -4..-1
  x 0.5..0.8  y 0..2.6  z -4..-3.95
  x 0.8..1.8  y 2.1..2.6  z -4..-3.95
  x 1.8..3.55  y 0..2.6  z -4..-3.95
  x 3.55..3.97  y 0.42..2.6  z -4..-3.95
  x 3.97..4.07  y 0..2.6  z -4..-3.95
  x 0.45..0.55  y 0..2.6  z -4..-1
  x 3.45..3.55  y 0..2.6  z -4..-2.9
  x 3.45..3.55  y 0.42..2.6  z -2.9..-2.1
  x 3.45..3.55  y 0..2.6  z -2.1..-1
  x 3.97..4.07  y 0..2.6  z -4..-1
  x -4.5..2.1  y 0..2.6  z -1.05..-0.95
  x 2.1..3.1  y 2.1..2.6  z -1.05..-0.95
  x 3.1..3.55  y 0..2.6  z -1.05..-0.95
  x 3.55..3.97  y 0.42..2.6  z -1.05..-0.95
  x 3.97..4.5  y 0..2.6  z -1.05..-0.95
  x -4.55..-4.45  y 0..2.6  z -1..4
  x 4.45..4.55  y 0..2.6  z -1..4
  x -4.5..4.5  y 0..2.74  z 4..4.1
  x 3.55..3.97  y 0.42..2.6  z -3.95..-1.05
house/stairs-cellar
  x -3..-2.8  y 0..0.12  z -0.7..0.7
  x -2.8..-2.6  y 0..0.24  z -0.7..0.7
  x -2.6..-2.4  y 0..0.36  z -0.7..0.7
  x -2.4..-2.2  y 0..0.48  z -0.7..0.7
  x -2.2..-1.7  y 0..0.6  z -0.7..0.7
  x -1.7..-1.5  y 0..0.72  z -0.7..0.7
  x -1.5..-1.3  y 0..0.84  z -0.7..0.7
  x -1.3..-1.1  y 0..0.96  z -0.7..0.7
  x -1.1..-0.9  y 0..1.08  z -0.7..0.7
  x -0.9..-0.4  y 0..1.2  z -0.7..0.7
  x -0.4..-0.2  y 0..1.32  z -0.7..0.7
  x -0.2..0  y 0..1.44  z -0.7..0.7
  x 0..0.2  y 0..1.56  z -0.7..0.7
  x 0.2..0.4  y 0..1.68  z -0.7..0.7
  x 0.4..0.9  y 0..1.8  z -0.7..0.7
  x 0.9..1.1  y 0..1.92  z -0.7..0.7
  x 1.1..1.3  y 0..2.04  z -0.7..0.7
  x 1.3..1.5  y 0..2.16  z -0.7..0.7
  x 1.5..1.7  y 0..2.28  z -0.7..0.7
  x 1.7..2.2  y 0..2.4  z -0.7..0.7
  x 2.2..2.4  y 0..2.52  z -0.7..0.7
  x 2.4..2.6  y 0..2.64  z -0.7..0.7
  x 2.6..2.8  y 0..2.76  z -0.7..0.7
  x 2.8..3  y 0..2.88  z -0.7..0.7
```

</details>

## Landing

Soft sand, nearly empty, a risky crossing. Landmark: the linen cupboard. **Furniture frozen 2026-12-23.**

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

### Shell of the landing

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-landing` | 11 x 0.14 x 4 | (12.5, 2.88, 8) | The floor of the room, with its holes for stairs and shafts. |
| `house/walls-landing` | 11.1 x 2.74 x 4.1 | (12.5, 2.88, 8) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |
| `house/stairs-attic-e` | 5 x 2.88 x 1.1 | (14.9, 2.88, 9.45) | Every step 0.12 m, flat and full width: bodies walk on the boxes. |
| `house/attic-shut-landing` | 0.1 x 2.6 x 1.1 | (12.5, 2.88, 8) | Stands there instead of the stairs when the storey behind them is not part of the round. A locked door goes into its doorway. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-landing
  x -5.5..5.5  y -0.14..0  z -2..2
house/walls-landing
  x -5.5..-0.1  y 2.6..2.74  z -2..2
  x 4.9..5.5  y 2.6..2.74  z -2..2
  x -0.1..4.9  y 2.6..2.74  z -2..0.9
  x 5.5..5.6  y 0..2.6  z -2..2
  x 1.5..5.5  y 0..2.74  z 2..2.1
  x -5.5..-3.1  y 0..2.6  z -2..-1.95
  x -3.1..-2.1  y 2.1..2.6  z -2..-1.95
  x -2.1..0.5  y 0..2.6  z -2..-1.95
  x 0.5..3  y 0..2.6  z -2..-1.95
  x 3..4  y 2.1..2.6  z -2..-1.95
  x 4..5.5  y 0..2.6  z -2..-1.95
  x -5.5..-5.45  y 0..2.6  z -2..-0.6
  x -5.5..-5.45  y 2.1..2.6  z -0.6..0.4
  x -5.5..-5.45  y 0..2.6  z 0.4..2
  x -5.5..-4.9  y 0..2.6  z 1.95..2
  x -4.9..-2.9  y 2.1..2.6  z 1.95..2
  x -2.9..-2.4  y 0..2.6  z 1.95..2
  x -2.4..-1.4  y 2.1..2.6  z 1.95..2
  x -1.4..1.5  y 0..2.6  z 1.95..2
  x -0.1..4.9  y 0..2.6  z 0.8..0.9
house/stairs-attic-e
  x -2.5..-2.35  y 0..0.12  z -0.55..0.55
  x -2.35..-2.2  y 0..0.24  z -0.55..0.55
  x -2.2..-2.05  y 0..0.36  z -0.55..0.55
  x -2.05..-1.9  y 0..0.48  z -0.55..0.55
  x -1.9..-1.4  y 0..0.6  z -0.55..0.55
  x -1.4..-1.25  y 0..0.72  z -0.55..0.55
  x -1.25..-1.1  y 0..0.84  z -0.55..0.55
  x -1.1..-0.95  y 0..0.96  z -0.55..0.55
  x -0.95..-0.8  y 0..1.08  z -0.55..0.55
  x -0.8..-0.3  y 0..1.2  z -0.55..0.55
  x -0.3..-0.15  y 0..1.32  z -0.55..0.55
  x -0.15..0  y 0..1.44  z -0.55..0.55
  x 0..0.15  y 0..1.56  z -0.55..0.55
  x 0.15..0.3  y 0..1.68  z -0.55..0.55
  x 0.3..0.8  y 0..1.8  z -0.55..0.55
  x 0.8..0.95  y 0..1.92  z -0.55..0.55
  x 0.95..1.1  y 0..2.04  z -0.55..0.55
  x 1.1..1.25  y 0..2.16  z -0.55..0.55
  x 1.25..1.4  y 0..2.28  z -0.55..0.55
  x 1.4..1.9  y 0..2.4  z -0.55..0.55
  x 1.9..2.05  y 0..2.52  z -0.55..0.55
  x 2.05..2.2  y 0..2.64  z -0.55..0.55
  x 2.2..2.35  y 0..2.76  z -0.55..0.55
  x 2.35..2.5  y 0..2.88  z -0.55..0.55
house/attic-shut-landing
  x -0.1..0  y 0..2.6  z 0.9..0.95
  x -0.1..0  y 2.1..2.6  z 0.95..1.95
  x -0.1..0  y 0..2.6  z 1.95..2
```

</details>

## Bedroom

Moonlight, deep blue. Landmark: the four-poster. **Furniture frozen 2026-12-23.**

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

### Shell of the bedroom

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-bedroom` | 7 x 0.14 x 6 | (3.5, 2.88, 3) | The floor of the room, with its holes for stairs and shafts. |
| `house/walls-bedroom` | 7 x 2.74 x 6.1 | (3.5, 2.88, 3) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |
| `house/chimney-bedroom` | 0.49 x 2.6 x 0.55 | (3.5, 2.88, 3) | The chimney breast; its mouth at the foot is 0.42 m high. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-bedroom
  x -3.5..-3.45  y -0.14..0  z -3..3
  x -3.01..3.5  y -0.14..0  z -3..3
  x -3.45..-3.01  y -0.14..0  z -3..2.5
  x -3.45..-3.01  y -0.14..0  z 2.95..3
house/walls-bedroom
  x -3.5..-3.45  y 2.6..2.74  z -3..3
  x -3.01..3.5  y 2.6..2.74  z -3..3
  x -3.45..-3.01  y 2.6..2.74  z -3..2.5
  x -3.45..-3.01  y 2.6..2.74  z 2.95..3
  x -3.5..3.5  y 0..2.6  z -3.1..-3
  x -3.5..-3.45  y 0..2.6  z -3..3
  x -3.5..-1.9  y 0..2.6  z 2.95..3
  x -1.9..-0.9  y 2.1..2.6  z 2.95..3
  x -0.9..1.1  y 0..2.6  z 2.95..3
  x 1.1..1.52  y 0.42..2.6  z 2.95..3
  x 1.52..3.5  y 0..2.6  z 2.95..3
  x 3.45..3.5  y 0..2.6  z -3..1.4
  x 3.45..3.5  y 2.1..2.6  z 1.4..2.4
  x 3.45..3.5  y 0..2.6  z 2.4..3
house/chimney-bedroom
  x -3.01..-2.96  y 0..2.6  z 2.45..3
  x -3.45..-3.01  y 0.42..2.6  z 2.45..2.5
window panes in the south wall (glass; the collision box of the wall goes on behind them)
  x 0.82..1.33  y 0.98..1.73
  x 0.82..1.33  y 1.77..2.29
  x 1.38..2.22  y 0.98..1.73
  x 1.38..2.22  y 1.77..2.29
  x 2.27..2.78  y 0.98..1.73
  x 2.27..2.78  y 1.77..2.29
```

</details>

## Nursery

Sunny yellow, toy colours. Landmark: the dollhouse. **Furniture frozen 2026-12-23.**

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

### Shell of the nursery

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-nursery` | 6 x 0.14 x 6 | (10, 2.88, 3) | The floor of the room, with its holes for stairs and shafts. |
| `house/walls-nursery` | 6 x 2.74 x 6.1 | (10, 2.88, 3) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-nursery
  x -3..3  y -0.14..0  z -3..3
house/walls-nursery
  x -3..3  y 2.6..2.74  z -3..3
  x -3..3  y 0..2.6  z -3.1..-3
  x -3..-0.6  y 0..2.6  z 2.95..3
  x -0.6..0.4  y 2.1..2.6  z 2.95..3
  x 0.4..3  y 0..2.6  z 2.95..3
  x -3..-2.95  y 0..2.6  z -3..1.4
  x -3..-2.95  y 2.1..2.6  z 1.4..2.4
  x -3..-2.95  y 0..2.6  z 2.4..3
  x 2.95..3  y 0..2.6  z -3..-2.1
  x 2.95..3  y 2.1..2.6  z -2.1..-1.1
  x 2.95..3  y 0..2.6  z -1.1..1.3
  x 2.95..3  y 0.42..2.6  z 1.3..1.72
  x 2.95..3  y 0..2.6  z 1.72..3
window panes in the south wall (glass; the collision box of the wall goes on behind them)
  x -0.08..0.43  y 0.98..1.73
  x -0.08..0.43  y 1.77..2.29
  x 0.48..1.32  y 0.98..1.73
  x 0.48..1.32  y 1.77..2.29
  x 1.37..1.88  y 0.98..1.73
  x 1.37..1.88  y 1.77..2.29
```

</details>

## Bathroom

Cold white and pale blue, no shade to hide in. Landmark: the bath. **Furniture frozen 2026-12-23.**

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

### Shell of the bathroom

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-bathroom` | 5 x 0.14 x 6 | (15.5, 2.88, 3) | The floor of the room, with its holes for stairs and shafts. |
| `house/walls-bathroom` | 5.1 x 2.74 x 6.1 | (15.5, 2.88, 3) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |
| `house/chute-bathroom` | 0.54 x 1 x 0.54 | (15.5, 2.88, 3) | The laundry chute. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-bathroom
  x -2.5..-1.45  y -0.14..0  z -3..3
  x -1.01..2.5  y -0.14..0  z -3..3
  x -1.45..-1.01  y -0.14..0  z -3..-2.95
  x -1.45..-1.01  y -0.14..0  z -2.51..3
house/walls-bathroom
  x -2.5..2.5  y 2.6..2.74  z -3..3
  x -2.5..2.5  y 0..2.6  z -3.1..-3
  x 2.5..2.6  y 0..2.6  z -3..3
  x -2.5..0  y 0..2.6  z 2.95..3
  x 0..1  y 2.1..2.6  z 2.95..3
  x 1..2.5  y 0..2.6  z 2.95..3
  x -2.5..-2.45  y 0..2.6  z -3..-2.1
  x -2.5..-2.45  y 2.1..2.6  z -2.1..-1.1
  x -2.5..-2.45  y 0..2.6  z -1.1..1.3
  x -2.5..-2.45  y 0.42..2.6  z 1.3..1.72
  x -2.5..-2.45  y 0..2.6  z 1.72..3
house/chute-bathroom
  x -1.01..-0.96  y 0..0.95  z -3..-2.46
  x -1.5..-1.45  y 0..0.95  z -3..-2.46
  x -1.45..-1.01  y 0.42..0.95  z -2.51..-2.46
  x -1.5..-0.96  y 0.95..1  z -3..-2.46
window panes in the south wall (glass; the collision box of the wall goes on behind them)
  x -0.98..-0.47  y 0.98..1.73
  x -0.98..-0.47  y 1.77..2.29
  x -0.42..0.42  y 0.98..1.73
  x -0.42..0.42  y 1.77..2.29
  x 0.47..0.98  y 0.98..1.73
  x 0.47..0.98  y 1.77..2.29
```

</details>

## Library

Half dark, green lamp. Landmark: the bookcases and the globe. **Furniture frozen 2026-12-23.**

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

### Shell of the library

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-library` | 7 x 0.14 x 4 | (3.5, 2.88, 8) | The floor of the room, with its holes for stairs and shafts. |
| `house/walls-library` | 7 x 2.74 x 4.1 | (3.5, 2.88, 8) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |
| `house/stairs-attic-w` | 5 x 2.88 x 1.1 | (3.9, 2.88, 9.45) | Every step 0.12 m, flat and full width: bodies walk on the boxes. |
| `house/attic-shut-library` | 0.1 x 2.6 x 1.1 | (3.5, 2.88, 8) | Stands there instead of the stairs when the storey behind them is not part of the round. A locked door goes into its doorway. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-library
  x -3.5..3.5  y -0.14..0  z -2..2
house/walls-library
  x -3.5..-2.1  y 2.6..2.74  z -2..2
  x 2.9..3.5  y 2.6..2.74  z -2..2
  x -2.1..2.9  y 2.6..2.74  z -2..0.9
  x -3.5..1.5  y 0..2.74  z 2..2.1
  x -3.5..-3.45  y 0..2.6  z -2..0.9
  x -3.5..-3.45  y 2.1..2.6  z 0.9..1.9
  x -3.5..-3.45  y 0..2.6  z 1.9..2
  x -3.5..-1.9  y 0..2.6  z -2..-1.95
  x -1.9..-0.9  y 2.1..2.6  z -2..-1.95
  x -0.9..1.1  y 0..2.6  z -2..-1.95
  x 1.1..1.52  y 0.42..2.6  z -2..-1.95
  x 1.52..3.5  y 0..2.6  z -2..-1.95
  x 3.45..3.5  y 0..2.6  z -2..-0.6
  x 3.45..3.5  y 2.1..2.6  z -0.6..0.4
  x 3.45..3.5  y 0..2.6  z 0.4..2
  x 1.5..3.5  y 0..2.6  z 1.95..2
  x 1.5..2.9  y 2.6..2.74  z 1.95..2
  x -2.1..2.9  y 0..2.6  z 0.8..0.9
house/stairs-attic-w
  x 2.35..2.5  y 0..0.12  z -0.55..0.55
  x 2.2..2.35  y 0..0.24  z -0.55..0.55
  x 2.05..2.2  y 0..0.36  z -0.55..0.55
  x 1.9..2.05  y 0..0.48  z -0.55..0.55
  x 1.4..1.9  y 0..0.6  z -0.55..0.55
  x 1.25..1.4  y 0..0.72  z -0.55..0.55
  x 1.1..1.25  y 0..0.84  z -0.55..0.55
  x 0.95..1.1  y 0..0.96  z -0.55..0.55
  x 0.8..0.95  y 0..1.08  z -0.55..0.55
  x 0.3..0.8  y 0..1.2  z -0.55..0.55
  x 0.15..0.3  y 0..1.32  z -0.55..0.55
  x 0..0.15  y 0..1.44  z -0.55..0.55
  x -0.15..0  y 0..1.56  z -0.55..0.55
  x -0.3..-0.15  y 0..1.68  z -0.55..0.55
  x -0.8..-0.3  y 0..1.8  z -0.55..0.55
  x -0.95..-0.8  y 0..1.92  z -0.55..0.55
  x -1.1..-0.95  y 0..2.04  z -0.55..0.55
  x -1.25..-1.1  y 0..2.16  z -0.55..0.55
  x -1.4..-1.25  y 0..2.28  z -0.55..0.55
  x -1.9..-1.4  y 0..2.4  z -0.55..0.55
  x -2.05..-1.9  y 0..2.52  z -0.55..0.55
  x -2.2..-2.05  y 0..2.64  z -0.55..0.55
  x -2.35..-2.2  y 0..2.76  z -0.55..0.55
  x -2.5..-2.35  y 0..2.88  z -0.55..0.55
house/attic-shut-library
  x 2.8..2.9  y 0..2.6  z 0.9..0.95
  x 2.8..2.9  y 2.1..2.6  z 0.95..1.95
  x 2.8..2.9  y 0..2.6  z 1.95..2
```

</details>

## Attic

Dusty rays, copper. Landmark: the model aeroplane. **Furniture frozen 2026-12-23.**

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

### Shell of the attic

| Asset | Size x, y, z (m) | Origin | Notes |
| --- | --- | --- | --- |
| `house/floor-attic` | 18 x 0.14 x 7 | (9, 5.76, 6.5) | The floor of the room, with its holes for stairs and shafts. |
| `house/walls-attic` | 18.2 x 2.78 x 7.2 | (9, 5.76, 6.5) | The room's side of every wall (0.05 m, outer walls 0.10 m) with all its doorways and mouse holes open, and its ceiling. A room with windows lists its panes below; they are made as in the flat. |
| `house/rail-attic-e` | 5.05 x 1.23 x 1.15 | (9, 5.76, 6.5) | A solid parapet around the stairs: nobody gets under or through. |
| `house/rail-attic-w` | 5.05 x 0.9 x 1.15 | (9, 5.76, 6.5) | A solid parapet around the stairs: nobody gets under or through. |
| `house/chimney-attic` | 0.49 x 1 x 0.55 | (9, 5.76, 6.5) | The chimney breast; its mouth at the foot is 0.42 m high. |

<details><summary>Collision boxes of the shell, from its origin</summary>

```
house/floor-attic
  x -9..-8.95  y -0.14..0  z -3.5..3.5
  x -8.51..-7.6  y -0.14..0  z -3.5..3.5
  x -2.6..3.4  y -0.14..0  z -3.5..3.5
  x -7.6..-2.6  y -0.14..0  z -3.5..2.4
  x 8.4..9  y -0.14..0  z -3.5..3.5
  x 3.4..8.4  y -0.14..0  z -3.5..2.4
  x -8.95..-8.51  y -0.14..0  z -3.5..-1
  x -8.95..-8.51  y -0.14..0  z -0.55..3.5
house/walls-attic
  x -9..9  y 2.5..2.64  z -3.5..3.5
  x -9..9  y 0..2.5  z -3.6..-3.5
  x -9..9  y -0.14..2.5  z 3.5..3.6
  x -9.1..-9  y 0..2.5  z -3.5..3.5
  x 9..9.1  y 0..2.5  z -3.5..3.5
  x -9..9  y 0.44..2.5  z -3.5..-2.6
  x -9..9  y 1.1..2.5  z -2.6..-2
  x -9..9  y 1.75..2.5  z -2..-1.3
house/rail-attic-e
  x 3.4..5  y -0.28..0.95  z 3.45..3.5
  x 3.35..8.4  y 0..0.9  z 2.35..2.4
  x 3.35..3.4  y 0..0.9  z 2.4..3.5
house/rail-attic-w
  x -7.6..-2.55  y 0..0.9  z 2.35..2.4
  x -2.6..-2.55  y 0..0.9  z 2.4..3.5
house/chimney-attic
  x -8.51..-8.46  y 0..1  z -1.05..-0.5
  x -8.95..-8.51  y 0.42..1  z -1.05..-1
```

</details>
