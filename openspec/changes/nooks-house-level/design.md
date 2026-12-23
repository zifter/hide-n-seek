# Design: The house

## D1. Numbers the layout is built on

Mouse 0.36 m high, radius 0.16 m, jump 0.70 m; cat 1.0 m high, radius 0.25 m, the same jump; net reach 1.8 m,
up to 1.0 m above the cat's feet. So furniture for climbing rises at most 0.60 m a step, mouse holes are 0.42 m
square, and every place a mouse can stand on is in the net's reach from some place the cat walks or jumps to. The
shelf above the sofa needs that jump: bots do not jump, so there a bot cat has to wait. From every place a cat can
jump to it also gets back, in all variants.
A storey is 2.88 m: 24 steps of 0.12 m, the step both bodies walk up, with a 0.5 m landing every fifth step so
that bots have waypoints on the stairs.

## D2. Areas

| Storey | Areas |
| --- | --- |
| Attic, y 5.76 | attic |
| Upper, y 2.88 | landing, library, bedroom, nursery, bathroom; gallery of the stair hall, balcony of the garden |
| Ground, y 0 | living room, kitchen, hall (the flat's places), stair hall, winter garden, pantry |
| Cellar, y -2.88 | boiler room, vault |

Mouse-only ways: the shelves inside the tower clock (ground to gallery), the chimney (attic and bedroom to
living room), the laundry chute (bathroom to boiler room), the drain (vault to boiler room), the passage behind
the library's books, holes in the walls. Drops go one way, and the cat can wait where they end.

## D3. Variants

S is for 2-5 players (120 s), M for 6-8 (150 s), L for 9-10 (200 s). The last column is from bot rounds: 30 per cell for S, 16-20 for M,
12 for L, with disguise and with storeys counted by the bots, without cheese carrying. The live flat gives 35-83% with 2
players, 43-84% with 4 and 50-88% with 6.

| Variant | Size | Open rooms | Cat starts | Mouse holes | Cheese places, way home | Mice caught by players, normal-hard cat |
| --- | --- | --- | --- | --- | --- | --- |
| `garden-flat` | S | living, kitchen, hall, garden | hall | hall, garden | 5, 12-16 m | 2: 40-87%; 4: 32-72%; 6: 52-75% |
| `pantry-flat` | S | living, kitchen, hall, pantry | hall | hall, living | 6, 12-20 m | 2: 57-70%; 4: 46-77%; 6: 44-79% |
| `garden-stairs` | S | living, hall, garden, stair hall | stair hall | hall, stair hall | 5, 10-16 m | 2: 23-47%; 4: 22-49%; 6: 33-60% |
| `pantry-stairs` | S | kitchen, hall, pantry, stair hall | stair hall | hall, stair hall | 6, 11-16 m | 2: 23-40%; 4: 17-51%; 6: 36-55% |
| `cellar` | S | hall, stair hall, pantry, boiler, vault | vault | hall, stair hall | 6, 11-24 m | 2: 27-37%; 4: 22-46%; 6: 29-52% |
| `balcony` | S | living, hall, garden, stair hall, library, landing | hall | hall, landing | 8, 10-21 m | 2-5, easy/normal/hard: 37/56/69% (see below) |
| `chimney` | S | living, hall, garden, library, bedroom | hall | hall, garden | 6, 12-17 m | 2: 30-57%; 4: 14-39%; 6: 24-55% |
| `bedrooms` | S | bedroom, nursery, bathroom, landing, library | landing | landing, bathroom | 4, 13-17 m | 2: 37-63%; 4: 28-53%; 6: 33-64% |
| `gallery` | S | stair hall, landing, library, bedroom, nursery | gallery | stair hall, landing | 8, 11-18 m | 2: 30-57%; 4: 22-53%; 6: 29-51% |
| `attic` | S | attic, landing, library | landing | landing, attic | 4, 13-18 m | 2: 33-50%; 4: 33-50%; 6: 33-57% |
| `ground` | M | living, kitchen, hall, garden, pantry, stair hall | stair hall | hall, stair hall | 9, 10-16 m | 6: 29-44%; 8: 26-46% |
| `kitchen-cellar` | M | kitchen, hall, pantry, stair hall, boiler, vault | vault | hall, stair hall | 9, 11-24 m | 6: 32-46%; 8: 23-40% |
| `garden-upper` | M | living, hall, garden, stair hall, library, landing, bedroom | gallery | hall, landing | 10, 10-21 m | 6: 28-44%; 8: 20-38% |
| `attic-nursery` | M | attic, landing, library, bedroom, nursery | landing | landing, attic | 8, 12-18 m | 6: 28-61%; 8: 23-59% |
| `long-chute` | M | bathroom, landing, stair hall, vault, boiler, pantry, hall | vault | landing, stair hall | 6, 11-24 m | 6, easy/normal/hard: 40/55/65% (see below) |
| `big-cellar` | L | living, kitchen, hall, garden, pantry, stair hall, boiler, vault | stair hall | hall, vault | 13, 10-21 m | 10: 19-44% |
| `big-upper` | L | living, kitchen, hall, garden, stair hall, library, landing, bedroom, nursery, bathroom | gallery | hall, landing | 14, 10-21 m | 10: 22-57% |
| `big-attic` | L | hall, garden, stair hall, library, landing, bedroom, nursery, bathroom, attic | gallery | hall, attic | 15, 10-21 m | 10: 18-40% |

`balcony` and `long-chute` were changed after the bot cat got its level from the room (`cat-by-room-size`), because the
mice did too well in them. Bot rounds with one person's mouse that hides or fetches cheese, 240 or more per level:

- `balcony` had no living room: 26/39/62% caught, cheese ended 12% of the rounds. Other cat starts, holes and cheese places
  changed nothing. The cat's way past all hiding spots was only 97 m, so the bot cat counted the map as small and stayed
  slow, though it has two storeys. The living room makes the way 127 m: 37/56/69%, cheese 7%. With the bot's level held the
  same, the room itself changes nothing, so it makes no odds for a person as the cat.
- `long-chute` had the nursery, a mouse hole in the vault and the cat in the gallery: 30/47/58% caught, cheese ended 18% of
  the rounds. Eight rooms in a row on three storeys were too many: in about half of the rounds the cat never searched one end,
  and with a hole at each end of the row, cheese was never far from home. Without the nursery, with the hole in the stair hall
  and the cat in the vault: 40/55/65%, cheese 10%. The vault has to stay: the laundry chute only leads down, so the boiler
  room would have one way out.

Dropped after bot rounds, because the mice were hardly ever caught: the attic with the stair hall (13-16% with a normal
cat), the laundry chute for a small group (six rooms 0-17%, five rooms 13-27%; it stays in
`long-chute`), the attic with the nursery for a small group (13-24%; it stays for 6-8), the whole ground floor with the cellar (5-12%), the
upper floor with the attic and the stair hall (12-21%). With more than one mouse, the mice win most rounds, because one
survivor is enough. That is a rule, not the layout: see D6.

`src/shared/maps/house-variants.ts` holds the list and `nextHouse(players, round, seed)`, the pure choice shared by server and
client. A variant with a room that has no art yet (`HOUSE_READY`) stays off, so rooms can go live in steps. All 14 have theirs.

Every room is the same in all variants: its floor and its side of the walls with all openings are one model each.
Only small pieces change: a locked door in a shut doorway, a board on a shut mouse hole, a lid on a hole in the floor. So
pieces keep their slots from round to round and the client loads only what is new.

## D4. What the checks promise

`test/shared/house.test.ts` runs on every variant: every link walks with the shared movement, every waypoint can be
reached and left, every room has at least two ways out for a mouse, at least four cheese places are 10-40 m from a hole for
a carrier, a disguise object stands within 3 m of every spot, a bot cat sees into every spot and its net gets there (but
for the shelf above the sofa), and there are at most 200 waypoints (what the bots' route search looks through). `scripts/house/check.ts` floods every place a
mouse can stand and finds none out of the net's reach of a cat that walks and jumps.

## D5. The switch

`LIVE` in `src/shared/maps/active.ts` says what the live game plays, `"house"` or `"flat"`. To undo the house, change
that word and deploy. The client and the Worker know both maps either way, so a room that is open during the deploy
plays on. The protocol version went from 5 to 6 with the house: a page left open from before knows only the flat, so it
must reload.

`__DEV_MAP__` is a build constant from `DEV_MAP`, for a development server on one map. In a build it is empty.

## D6. Needed from other owners before the house goes live

- **Bots:** storeys count in the distance to a spot (its own change, `zifter/bots-storeys`); bots carry cheese, so that
  balance can be judged with it.
- **Light:** the shade grid takes 1.0-2.7 s to compute on a desktop for the house (0.24 s for the flat): bake it or
  compute it in a worker; key light and sun must not pass through floors.
- **Rules (owner):** what the cat needs for a win at 6-10 players; one survivor is too easy for the mice.

## D7. Loading and frame cost

A variant lists only its own pieces, each with the rooms it belongs to, so the client loads the next variant's new
models while players wait in the room. Opening the page takes about 2.5 MB (menu, living room,
characters; scripts and models packed). The first round of a visit adds its variant, 1.3-3.0 MB for 2-5 players and up to 4.7 MB
for 9-10, so page and first round together stay under 8 MB. Later rounds load only what is new. The grey-box draws 118-276 calls and 58-250 thousand triangles per frame, over the 150 calls allowed on
Low: only the current room and what is seen through its open doors should be drawn.
