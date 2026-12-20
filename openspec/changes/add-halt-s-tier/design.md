# Design: The Branch-Line Halt, tier S, and the parcel belt

## Context

- **Level format and rules.** Levels use the `redesign-house-level` format and rules:
  - boxes are the gameplay truth;
  - every reachable hider pose must be nettable;
  - the seeker keeps a spare of at least 25% after touring every hide spot;
  - carries are 10-40 m;
  - there are two ways out of every drop zone.

  `level:check` validates each tier and pins the result in a stamp.
- **Movement** is client-simulated and server-checked (`checkMove`: horizontal speed with a 0.3 m
  budget, vertical speed, a credit capped at 500 ms). Bots step on the server.
- **Map choice and per-map readiness** come from `add-map-choice` (phase 1). This change registers
  the halt as a private map.
- **Review of PR #22.** It kept the halt concept and found no copied layout. It found:
  - the S loop went through a wall;
  - the chute endpoints were impossible;
  - the belt clearances were too small;
  - the planks were shortened;
  - the gate reported false passes (unrounded spares below 25%).

  The sketch model here fixes these and asserts them (D4).

## Goals / Non-Goals

**Goals:**
- the halt concept for all phases;
- a static S tier that plays well and reads well on a phone;
- the belt with an authoritative support rule;
- the static-fallback rule for all later phases.

**Non-Goals:** any triggered or timed mechanism (phases 3-5); tiers M, L and LG as level data.

## Decisions

### D1. Setting and recommendation

The rule: an original layout, names and landmarks, and only general lanes-and-mid principles. No
layout is traced from any game. The review found no copied topology or signature landmark, and the
check is repeated on the final blockout and art.

| | A. Branch-Line Halt (recommended) | B. Sandstone Hill Town | C. Clockmaker's Workshop |
|---|---|---|---|
| Pitch | A country railway halt at night: platform, waiting hall with a stove, ticket office, café, luggage and parcels rooms, the stationmaster's flat above, a coal store and a goods yard | A sun-baked southern hill town: lower street, market square with a well, rooftop walk, cistern, bell tower | A clock-and-toy workshop in a narrow town house round a tall stairwell |
| Lanes | Platform, hall (the mid), staff corridor, and a sunken flank (the track bed) | Terraces | Front shop, workbench room, back stair |
| Mechanisms | Belt, lift, see-saws, trapdoor, dumbwaiter, chute; LG experiments: turntable, hoist | Well bucket, water wheel, awning see-saws, pulley line, grain chute | Counterweight lift, gears, pendulum, toy-train loop, cuckoo trapdoor |
| For | Lanes and dense rooms come naturally; mechanisms belong in a station; night contrasts with the house | Bright and open; the owner's idea | The richest mechanics |
| Against | Night lighting is new art | Mostly outdoors: long sight lines, weak hiding, sky and outdoor light, heavier on phones | Most parts rotate, which box physics does not model; hard to read on a phone |

Recommendation: **A, the Branch-Line Halt** («Полустанок», a working name the owner may change).
B suits a later map once outdoor lighting exists.

### D2. The whole layout (roadmap)

Coordinates are in metres, with x east and z south. The site is 27 x 21 m (z from -3 to 18), plus
a 27 x 10 m goods yard in LG.

| Floor | y | S | M adds | L adds | LG adds |
|---|---|---|---|---|---|
| Track bed | -0.9 | - | the sunken track bed | - | - |
| Ground | 0 | platform, waiting hall, ticket office, café, café kitchen, staff corridor | platform ends, luggage room, parcels room | - | goods yard, goods shed |
| Upper | 3.6 | - | - | parlour, bedroom, clock gallery, flat kitchen | - |
| Cellar | -3.0 | - | - | - | coal store (coal stair to the yard) |

**Lanes, from north to south:**
- **The platform (north lane).** Long and exposed; benches, a trolley, churns and canopy pillars
  break the sight lines.
- **The waiting hall (the mid).** The stove is its landmark, and the seeker spawns inside the
  platform doors.
- **The staff corridor (south lane).** A 2 m choke with the belt.
- **The track bed (the M flank).** 0.9 m down, reached by ramps at the ends and one-way drops.

**Connectors:** the ticket hatch (a mouse-only gap), the café counter gap, the corridor doors to
the ticket office, the hall and the kitchen, and in M the luggage and parcels doors.

**Loops:**
- S: platform → hall → corridor → ticket office → platform.
- M: track bed ↔ platform by the ramps and drops, and the luggage–parcels–kitchen ring.
- L: ticket office ↔ parlour by the flat stair; the gallery drop back to the hall; the lift and
  the dumbwaiter (later phases).
- LG: luggage, parcels and kitchen ↔ yard; the yard ↔ coal store by the coal stair.

**Mechanisms by phase:**

| Phase | Mechanism | Tier |
|---|---|---|
| 2 | belt | S |
| 3 | lift ground ↔ upper | L |
| 4 | platform see-saw | S |
| 4 | track see-saw | M |
| 4 | trapdoor | LG |
| 4 | dumbwaiter | L |
| 4 | chute | L |
| 4 | lift cellar stop | LG |
| 5 | turntable and hoist (experimental) | LG |

Sketches (generated): `maps/halt-tier-S.svg`, `-M`, `-L`, `-LG`, `maps/halt-mechanisms.svg`,
`maps/option-b-sandstone-town.svg` and `maps/option-c-clockmakers-workshop.svg`. The PNGs are in
the media folder.

### D3. Sketch metrics

These come from `layout/gen-plan.mjs` (`layout/metrics.md`). Spares are unrounded and checked
against 25%:

| Tier | Players | Seek | Hide spots | Spare (full plan) | Spare (static fallback) | Carries |
|---|---|---|---|---|---|---|
| S | 2-5 | 120 s | 27 (26 in phase 2) | 41.24% | 45.16% | 11.2-14.3 m |
| M | 6-8 | 150 s | 36 | 32.55% | 34.57% | 11.2-19.6 m |
| L | 9-10 | 200 s | 43 | 33.65% | 36.64% | 11.2-16.8 m |
| LG | 9-10 | 200 s | 44 | 26.95% | 30.42% | 10.6-15.0 m |

- **The S headroom (41%)** lets the blockout add up to 6 S spots if playtests ask for them, but
  every S spot also counts in LG (26.95%), so LG then sheds one of its own per S spot.
- **The model** is a sketch. `level:check` re-measures the blockout with free space and the
  physics. The model's objective is the seeker's time: walking, belt, climbs and rides, plus checks.

### D4. Assertions in the sketch model

The generator fails on any of these (review of PR #22, finding 5):
- **Walls.** A door or a gap is not on a wall shared by its two zones.
- **Linked passages.** A linked passage (stair, ramp, drop, chute, lift, trapdoor, see-saw) has an
  end outside its zone. Also:
  - a stair runs longer than its walk;
  - a chute runs more than 2.5 m sideways;
  - a vertical part's stops are not above each other.
- **Mechanisms.**
  - Two mechanisms are less than 2 m apart on one floor or in one vertical stack.
  - A mechanism is within 3 m of the seeker spawn.
  - A stair end or a door is on the belt.
- **Targets.**
  - A tier's spare is below 25% (unrounded), in the full plan or in the static fallback.
  - A carry is outside 10-40 m walked, or rides more than 15 s.
  - A mouse cannot reach a hide spot.

It writes only its known outputs. Other files in `maps/` are never touched.

### D5. Tier S content

- **Hide spots: 26** (10 obvious, 12 clever, 4 risky). The 27th, the timetable shelf, comes with
  the see-saw in phase 4.
- **Cheese:** the bench lunch box, the stove shelf, the clerk's tray and the café cheese board.
- **Holes:** platform west and café kitchen.
- **Disguise props.** At least 4 of each kind, with halt variants: enamel mugs, preserve jars,
  felt slippers, ticket books, a cactus in a tin.
- **Readability on a phone:**
  - Warm lamp pools mark the hall and the café, cool moonlight marks the platform, and the
    corridor has a cold work light.
  - Floor arrows and a mouse-hole icon at each hole's wall point home.
  - The stove, the station clock and the café counter are the landmarks.
- **Camping.** The corridor is entered by three doors (ticket office, hall, kitchen), so the cat
  cannot camp the south lane from one door.

### D6. The parcel belt

- **Shape.** 6 m x 0.8 m at 0.25 m high, so carriers board it by the step-up. It sits along the
  corridor from x 10.5 to 16.5, with 0.6 m walkways on both sides (the cat is 0.5 m wide). It is
  more than 3 m from the seeker spawn and more than 2 m from the lift (phase 3). No door or stair
  opens onto it.
- **Motion.** Always on, 0.8 m/s west, a surface velocity on static boxes: no moving collision and
  no timeline. Scrolling arrows on the belt show the direction.
- **Physics.**
  - A walker whose feet are supported by the belt's top face at the start of a step gets the
    surface velocity added to its own.
  - Walking against the belt is slower, and the walkways are the normal-speed way east.
  - Bots get this through the shared walker.
- **Server check (authoritative support).**
  - `checkMove` credits belt motion for the time the player was supported by the belt top within
    the upload interval. Support counts only when the feet are within 0.05 m of the top face and
    the footprint overlaps it.
  - The interval is split where the straight segment from the previous to the next position
    enters or leaves the belt's footprint, and only the supported part is credited, at 0.8 m/s
    along -x.
  - A player who never touched the belt gets no credit. Tests cover boarding mid-interval,
    leaving by a jump, packet gaps up to the 500 ms credit cap, and faked belt speed off the belt.
- **Validator.**
  - Free-space walks and carries use the belt velocity, so routes west along it are faster.
  - A belt never makes a spot uncatchable: the cat stands on it or on the walkways.
  - The belt is part of the level hash, and its physics joins the stamp sources.

### D7. Static fallback

Every tier of the halt meets the spare and carry targets with no mechanism but the belt (D3).
Each later phase keeps this true, so no mechanism is ever needed to reach a spot, carry a cheese or
leave a zone. Mechanisms add shortcuts, risks and fun.

### D8. Art list (S first; the full list for later phases)

- **S:**
  - the structure kit: brick and plaster walls, doors and windows, the platform edge with a lip,
    the canopy with pillars, the ticket window and the hatch;
  - benches, the iron stove, the newspaper stand, lost-property shelves, the umbrella stand and a
    potted palm;
  - the luggage trolley with cases, milk churns, flower tubs and the timetable board;
  - the clerk's desk, the safe, the ticket rack and the waste basket;
  - the café counter with a glass case, tables and chairs, the cake stand and the coat rack;
  - the range, sink, larder and flour sacks;
  - lockers and the boot rack;
  - the belt (scrolling UV);
  - night materials: lamp pools, moonlight and a dark-blue ambient;
  - the prop variants.
- **M:**
  - track, sleepers and ballast, the buffer stop, the end ramps and the platform ends;
  - trunks and suitcases, the luggage cage;
  - pigeonholes, mail sacks and the sorting table.
- **L:**
  - parlour, bedroom and flat kitchen furniture;
  - the clock case with a large face (the gallery landmark) and rail planters;
  - the flat stair;
  - the lift cage with grille doors, and the dumbwaiter;
  - the chute.
- **LG:**
  - the goods wagon (mice pass underneath), crates, the coal heap and the signal box;
  - the shed with a workbench, a tool shelf and a loft with a stair;
  - the coal store and coal stair;
  - the trapdoor and lever;
  - the turntable and hoist (phase 5).

Per-zone needs lists follow the house's `art-needs.md` format. They are written with each tier's
blockout.

### D9. Phone and server budgets for S

- **Phone.** On the reference phones (Galaxy A52 and iPhone 11), a 10-player round of 3 minutes on
  the dressed S keeps a median of 30 fps or more and fewer than 5% of frames over 50 ms, with no
  loading stall over 200 ms after the round starts. Memory is recorded.
- **Server.** The full-loop benchmark runs on the halt's S and keeps `onTick` p99 under 12 ms.
- **CI.** The halt's S level job stays under 60 minutes.

These measurements gate the art for M and the later phases.

## Risks / Trade-offs

- [Night lighting costs frames] → Baked lighting, one point light per zone at most, and
  measurement before more art.
- [The belt invites ping-pong exploits on the movement check] → Credit is granted only for the
  supported part of the interval, plus tests for gaps and faked speeds.
- [S may feel too easy for the cat with 41% spare] → Playtests decide; up to 6 spots can be added
  within LG's margin.

## Migration Plan

- The halt is registered private. Players see nothing until the owner approves making it public
  (at the end of phase 4 at the earliest).
- **Rollback:** unregister the map.
