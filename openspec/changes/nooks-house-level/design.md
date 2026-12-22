# Design: The house

## D1. Numbers the layout is built on

Mouse 0.36 m high, radius 0.16 m, jump 0.70 m; cat 1.0 m high, radius 0.25 m, no jump; net reach 1.8 m,
up to 1.0 m above the cat's feet. So furniture for climbing rises at most 0.46 m a step, mouse holes are
0.42 m square, and nothing a mouse can stand on is more than 1.0 m above every place the cat can stand near it.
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

## D3. One cat cannot search the whole house

Bot rounds, share of mice caught, normal to hard cat, 36 rounds each, no cheese carrying, with the bot cat
taking storeys into account (D6, not in main):

| Players | Open besides the core | Caught |
| --- | --- | --- |
| 5, 120 s | garden | 28-55% |
| 5, 120 s | pantry | 40-64% |
| 7, 150 s | garden and pantry | 31-49% |
| 7, 150 s | cellar (with the pantry) | 23-44% |
| 7, 150 s | upper floor | 20-32% |
| 9, 200 s | garden and cellar | 25-39% |
| 9, 200 s | cellar and upper floor | 19-28% |
| 9, 200 s | upper floor and attic | 18-29% |

The more is open, the fewer are caught; everything at once was worst. So each size has two or three sets of
wings that take turns, which also brings variety and small downloads. With the upper floor open the cat starts
on the gallery, between the storeys.

Mice won 81-100% of these rounds, because one survivor is enough. That is a rule, not the layout: see D6.

## D4. What the checks promise

`test/shared/house.test.ts` runs on all eight layouts: every link walks with the shared movement, every waypoint
can be reached and left, every room has at least two ways out for a mouse, cheese is 10-40 m from a hole for a
carrier, a disguise object stands within 3 m of every spot, and there are at most 200 waypoints (what the bots'
route search looks through). `scripts/house/check.ts` floods every place a mouse can stand and finds none out of the
net's reach.

## D5. The switch

`__DEV_MAP__` is a build constant from `DEV_MAP`, shared by the client and the Worker, so both hold the same map
without a protocol change. In a build it is empty and the house is not bundled.

## D6. Needed from other owners before the house goes live

- **Bots:** distance to a spot counts storeys, `roomOf` looks at the height, `assignSpots` too; the cat remembers
  a share of the map's spots (0.75) instead of 6-9; bots carry cheese, so that balance can be judged with it.
- **Light:** the shade grid takes 1.0-2.7 s to compute on a desktop for the house (0.24 s for the flat): bake it or
  compute it in a worker; key light and sun must not pass through floors.
- **Rules (owner):** what the cat needs for a win at 6-10 players; one survivor is too easy for the mice.

## D7. Loading and frame cost

The core stays in the first download. A wing's models load while players gather in the room; its blocks stand in
until then, as today. Estimated new models: stair hall 1.2 MB, garden 1.1, pantry 0.6, cellar 1.7, upper floor
2.6, attic 1.2. The grey-box draws 118-276 calls and 58-250 thousand triangles per frame, over the 150 calls allowed on
Low: only the current room and what is seen through its open doors should be drawn.
