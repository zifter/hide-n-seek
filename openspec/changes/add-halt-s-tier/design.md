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
- **The staff corridor (south lane).** A 2.4 m choke with the belt and a walkway on each side.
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
| S | 2-5 | 120 s | 27 | 41.87% | 41.87% | 11.2-14.3 m |
| M | 6-8 | 150 s | 36 | 33.06% | 33.06% | 11.2-19.6 m |
| L | 9-10 | 200 s | 43 | 33.66% | 33.66% | 11.2-16.8 m |
| LG | 9-10 | 200 s | 44 | 28.02% | 28.02% | 10.6-15.0 m |

- **Same spots both ways.** The static fallback keeps every spot: the timetable shelf has a static
  route (crate steps) from phase 2, and the see-saw only adds a faster one. The seeker's tour uses
  no mechanism, so its spare is the same both ways. The carries differ, and both sets pass.
- **The S headroom (42%)** lets the blockout add up to 6 S spots if playtests ask for them. Every
  S spot also counts in LG (28.02%), so LG then sheds one of its own per S spot.
- **The model** is a sizing estimate, not proof. `level:check` re-measures the blockout with free
  space and the physics.
  - The model's objective is the seeker's time: walking, belt, climbs and rides, plus checks.
  - Mouse reach is checked from both hider spawns (platform and café), and every hide spot must
    have a way to a hole.
  - Carries use a label-setting search over walked metres and ride seconds, so a route over the
    15 s ride cap never hides a valid longer walk.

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
  - A mouse cannot reach a hide spot from a hider spawn, or cannot get from a spot to a hole.
- **Belt walkways.** A walkway beside the belt leaves less than 0.15 m of margin for the cat after
  the 0.1 m walls that `compile.ts` builds inside each zone.

It writes only its known outputs. Other files in `maps/` are never touched.

### D5. Tier S content

- **Hide spots: 27** (10 obvious, 12 clever, 5 risky). The timetable shelf (1.2 m) is reached by
  crate steps: 0.29 m and 0.58 m, then a 0.62 m hop for mice. The cat nets it from the platform.
  The see-saw (phase 4) only adds a faster way up.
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
- **Hider spawns.** There are two spawn zones, the platform and the café, with twelve distinct
  points: six in each zone, at least 0.8 m apart, at least 0.6 m from any spot and at least 1 m
  from any mechanism. The engine gives each hider its own point, so up to nine hiders (the
  10-player stress roster) never share one. The generator asserts this, and `level:check` checks
  every point stands.

### D6. The parcel belt

- **Shape.**
  - 6 m x 0.6 m with its top at 0.25 m, so carriers board it by the step-up. It runs along the
    corridor from x 10.5 to 16.5.
  - The corridor is 2.4 m wide (z 12 to 14.4). After the 0.1 m walls that `compile.ts` builds
    inside the zone, each walkway is 0.8 m. That leaves 0.3 m of steering margin for the 0.5 m
    cat; the re-review measured zero margin with the earlier 2 m corridor.
  - The belt is more than 3 m from the seeker spawn and more than 2 m from the lift (phase 3).
    No door or stair opens onto it.
- **Verified on the compiled level** (task 2.1):
  - an eastbound cat path on each walkway, in free-space cells and with `stepWalker`;
  - bot navigation along both walkways;
  - touch steering in phone emulation.
- **Motion.** Always on, 0.8 m/s west. It is a surface velocity on static boxes: no moving
  collision and no timeline. Scrolling arrows on the belt show the direction.
- **Physics.**
  - A walker standing on the belt gets its surface velocity added to its own. Standing on it uses
    the same rule as all support: the feet at the top face and the footprint overlapping it. A
    walker whose centre has passed the end but whose footprint still rests on the lip is carried
    until it leaves (review of PR #24: the centre rule stranded riders on the west lip).
  - A walker that leaves the belt by a jump or a fall keeps the belt's horizontal velocity (the
    launch velocity) until it lands. A jump on the belt therefore lands where the belt would have
    carried it.
  - Walking against the belt is slower; the walkways are the normal-speed way east.
  - Bots get all of this through the shared walker.
- **Server check: support and a confirmed launch, not a reconstruction.** The server does not
  infer steps or jumps from the endpoints of an upload. It keeps, per walker, a belt state of
  `off`, `on` or `launched { at }`, which it changes only from accepted positions:
  - **`on`:** the accepted position is supported by the belt. Supported means the feet are within
    0.05 m above the top face and the footprint overlaps it.
  - **`launched`:** the previous accepted position was `on` (or `launched`), and the new one is
    supported by nothing (airborne above the belt's height). This is the server-confirmed launch
    velocity: 0.8 m/s along -x.
  - **`off`:** the accepted position is supported by anything other than the belt, the launch has
    lasted 1,200 ms (longer than any jump or fall from the belt), or the walker was never on the
    belt.

  Credit for an upload interval, 0.8 m/s along -x times the interval:
  - **Full credit** if the state at its start was `on` or `launched`. This covers riding, jumping
    on the belt, jumping off it and the landing interval, which matches the physics because the
    launch velocity lasts until landing.
  - **No credit** if the state at its start was `off`, which includes boarding. Boarding loses at
    most one interval: 0.8 m/s × 100 ms (the upload interval) = 8 cm, within the 0.3 m tolerance.
  - **The step-up allowance.** A move that ends standing on a surface at most one step-up (0.3 m)
    above the previous position is allowed that rise whatever the interval. The physics lifts a
    walker onto a step in one frame, and a boarding upload can come 8 ms after the previous one
    at 120 Hz. Re-review of PR #24: at 60 and 120 Hz with the tolerance used up, the 0.25 m step
    onto the belt failed the vertical speed check. Airborne movement keeps its bounds, and a
    larger rise is still a violation.
  - **Credit starts at release.** Credit for an interval starts at the later of the previous
    accepted time and the end of a trap hold, even when no upload came during the hold (a still
    client sends nothing). Re-review of PR #24.
  - **One check.** The room and the tests run one shared function (`checkWalkerMove`): belt
    credit, the step-up allowance, the hold clamp and the next belt state.
  - **The boarding upload.** The client uploads its position at once on the frame it boards a
    belt, outside the regular 100 ms cadence. The server therefore sees the walker `on` before a
    jump can carry it onward unseen. Review of PR #24: boarding from the floor and jumping before
    the next regular upload otherwise left every airborne interval uncredited and was rejected
    at 500 ms. A crossing the server never saw keeps getting no credit.
  - The landing interval may over-credit by at most the part after touchdown: 8 cm.

  Both bounds hold per transition, not per interval, so the tolerance recovers between them. A
  packet gap of up to 500 ms (the credit cap) while boarding loses at most 0.4 m and may give a
  small correction. That is accepted and tested. Tests use shared-walker traces at 30 Hz with
  100 ms uploads, and each asserts zero correction unless noted:
  - stepping on and off;
  - a full-speed westward run with a jump on the belt through landing, followed by a second jump;
  - the same with the tolerance already used up;
  - boarding from the floor and jumping before the next regular upload (no correction with the
    boarding upload; without it, the unseen crossing earns no credit);
  - a jump off the belt onto the floor;
  - a curved path across the belt end;
  - a crossing with both endpoints off (no credit);
  - a 500 ms gap while boarding (a bounded correction);
  - belt speed claimed on the platform (corrected).
- **Idle riders.**
  - A human on the belt whose uploads stop for more than 250 ms is carried by the server with the
    shared walker and no input, in 30 Hz steps. It goes along the belt, off its end by the same
    footprint rule and onto the floor, exactly where the client's own walker would come to rest.
  - Each advance moves the walker's accepted position and its time (`prev`, `prevAt`) to the
    advanced point, so no interval is credited twice.
  - **Reconciling the resume.** When the carrying starts and when it ends, the rider gets a
    `belt` correction with an id (`ack`). Until the client's upload answering the latest correction
    (marked `resync` with that `ack`; the client sends it at once) or for 1 s at most, the server
    ignores uploads. Those uploads were sent before the correction and would otherwise undo the
    advance within the tolerance. An answer to an older correction is as stale as any other, and
    it stays stale after the wait: the server keeps the latest correction id and ignores an upload
    carrying any other id at any time (re-review of PR #24: a delayed answer to the first
    correction arrived after the 1 s wait and restored the belt position).
    Re-review of PR #24: the answer to the first correction restored the belt position after the
    second had put the rider on the floor. Old clients that send no `ack` wait out the 1 s.
  - Snapshots, the net and line of sight use the advanced position.
- **Items and traps.**
  - Cheese dropped on the belt is placed at once on the floor 0.3 m past the west end, where the
    belt would leave it. It sends one drop event and no per-tick cheese traffic, so there is no
    visible ride.
  - Mousetraps cannot be placed on the belt.
  - A trap never holds a rider: a walker the server holds as `on` or `launched`, or whose position
    is on a belt, does not trigger a trap even within its reach. Review of PR #24: a floor trap
    beside the belt held a rider, and the idle advance then released it 3.2 m away.
  - Held time is never carried or credited afterwards: while held, the accepted time follows the
    clock.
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

- **Phone.** Tier S is for 2-5 players and 120 s, so a private stress harness (dev only) forces
  tier S with 10 players (bots and scripted clients) for 180 s. On the reference phones (Galaxy
  A52 and iPhone 11), the dressed S under the harness keeps:
  - a median of 30 fps or more;
  - fewer than 5% of frames over 50 ms;
  - no loading stall over 200 ms after the round starts.

  Memory is recorded.
- **Server.** The full-loop benchmark runs on the halt's S and keeps `onTick` p99 under 12 ms.
- **CI.** The halt's S level job stays under 60 minutes.
- **Stamping a private map with only some tiers.** `level:check --write` stamps every tier
  today. For a private map under construction it gains `--partial`, which writes a stamp listing
  its validated tiers.
  - Bots and solo refuse tiers the stamp does not list.
  - A public map needs all four tiers in its stamp; CI enforces that before the registry flag can
    change.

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
