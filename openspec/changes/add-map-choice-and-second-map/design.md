# Design: Map choice and a second map with moving mechanisms

## Context

- See `proposal.md` for the motivation. This is a plan; nothing here is built yet.
- **Levels today** (`src/shared/level/`):
  - A level is a `LevelDef`: zones, instances, openings, spots, a nav graph, props and lamps.
    It compiles per tier (S, M, L, LG) into axis-aligned boxes, and both the client and the
    server read those boxes.
  - `LEVELS` registers the shipped levels, each with a committed contract stamp.
  - `DEFAULT_LEVEL` (`grandma-house`) is what every room plays (`default-grandma-house`). The dev
    `?level=` parameter is honoured only by a development Worker.
  - The tier comes from the players in the round (`tierForRound`): S for 2-5, M for 6-8, and L or
    LG alternating for 9-10. Seeking lasts 120, 150 or 200 s by the same bands.
- **Movement is client-authoritative and server-checked:**
  - A client simulates its own walker (`stepWalker`) and uploads positions.
  - The room checks each upload with `checkMove`: horizontal speed with a 0.3 m tolerance budget,
    a vertical speed limit and a credit capped at 500 ms. It sends a correction when a check
    fails.
  - Bots are simulated by the room with the same `stepWalker`.
  - Snapshots go out every 100 ms, and other players are interpolated.
- **Validation:**
  - `level:check` validates every tier. It covers structure, physics walks of every nav move, and
    free-space reachability for the mouse and seeker bodies, and it checks that every reachable
    hider pose can be netted.
  - Its result is pinned in a stamp (level hash plus a hash of the physics sources). The full run
    for the house takes about an hour locally; CI runs one cached job per tier.
  - The bot contract re-checks the stamp in the Worker. Golden runs pin bot rounds on the kitchen
    pilot.
- **Art:** one art pack (`public/assets/`) with a manifest. The size budget is 8 MB total, with
  1.5 MB for the level category.
- **Bodies:** the mouse is 0.16 m in radius and 0.36 m tall. The cat (the seeker) is 0.25 m in
  radius and 1.0 m tall. Both walk at 3 m/s, step up 0.3 m and jump about 0.7 m. Carriers move at
  75% and do not jump. Disguised hiders move at 40% with no jump. Ghosts fly freely.

## Goals / Non-Goals

**Goals:**
- A host or a solo player chooses the map; the pipeline (stamps, CI, bots, art) carries N maps.
- An original second map that reads like a competitive lanes-and-mid map at mouse scale. It has
  several floors and moving mechanisms, and is fun for both roles in all four tiers.
- Mechanisms that stay fair (no permanent safety spots, warning before motion), work on phones,
  and keep the server authoritative and the bots and the validator in charge.

**Non-Goals:**
- Rotating collision in general. The physics stays axis-aligned boxes; the one rotating mechanism
  is modelled with axis-aligned pieces (D7).
- Physics-driven objects (pushable crates, ragdolls) and player-to-player pushing.
- A map editor or user-made maps.

## Decisions

### D1. Map choice: the host picks, «Random» resolves at round start

- **Who.**
  - In a room, only the host picks, in the lobby or between rounds (the results screen). Other
    players see the choice.
  - In solo, the player picks in the solo panel. It is remembered on the device like the other
    solo settings.
- **Options.**
  - Every public map whose player range includes the current player count, plus «Random».
  - The house stays the default for new rooms and for rooms stored before this change.
  - A map outside the player range is shown disabled with its range ("6-10 players").
- **When it applies.**
  - The choice is the room's `nextLevel`, and it applies from the next round start.
  - A round in progress always finishes on its own map.
  - Late joiners and reconnecting players get both `level` (the current map) and `nextLevel` in
    the room view.
- **«Random».**
  - The server resolves it at round start with the room's seeded RNG. It picks among the eligible
    public maps and prefers a different map from the last round when two or more are eligible.
  - The round intro names the map for everyone. «Random» stays selected for the next round.
- **Player range and tiers per map.**
  - Each map declares `players: { min, max }` and a tier table (players in the round to tier,
    with the L/LG alternation rule where it has both). Both maps use the current table.
  - Seeking times stay by player count (120, 150 and 200 s). A map may override them later
    (`seekingMsBySize`), but the halt does not.
- **A map becomes ineligible before round start** (for example, players left): the round falls
  back to the default map. The lobby shows a one-line notice.
- **Protocol (additive).**
  - The host sends `setLevel` with a map id or `"random"`. The server rejects it from non-hosts,
    for unknown or non-public ids, and for maps outside the player range (with a reason).
  - The room view carries `nextLevel`.
  - The solo creation body may name a public map. Production accepts this only for maps marked
    `public` in the registry. The dev `?level=` parameter still accepts any shipped map in
    development.
- **Alternatives considered:**
  - A vote by all players: slower lobbies and a tie rule. It can be added later on top of
    `nextLevel`.
  - A fixed rotation: removes the host's say. «Random» covers variety.

### D2. Several maps in the pipeline

- **Registry.** `LEVELS[id]` gains:
  - `public` (shown in production pickers);
  - `name` (i18n key) and `players`;
  - a tier table;
  - `artPack` (the pack id to load).

  The halt ships with `public: false` until the owner approves it after playtests.
- **Stamps.**
  - Each map keeps its own stamp file (as today), and `level:stamp` and `level:check` take
    `--level <id>`.
  - The mechanism code (D7) joins the physics stamp sources. Any change to shared physics or the
    validator restamps every map: about 1 h per map locally, so it runs per map in parallel.
- **CI.**
  - The `level` job becomes a matrix of map × tier (8 jobs for two maps), each cached by a key
    made from the shared stamp sources and that map's own files.
  - A change to one map runs only its four jobs. Each job stays under 60 minutes; the limit is
    90.
- **Bots.** The bot contract check is already per level and cached per isolate. It gains the
  mechanism checks (D9). Golden runs gain one seeded round per role on the halt: replay-checked
  first, pinned once the halt is stable.
- **Art.**
  - The pack splits into a shared pack (characters, disguise props, UI stills) and one pack per
    map.
  - A client loads the shared pack and the pack of the map it is about to play.
  - The lobby preview loads the chosen map's pack in the background. Until it arrives, the
    preview uses the compiled boxes (the overview already draws them).
  - Size budget per map pack: 1.5 MB in the `level` category. The 8 MB total is per session
    path (shared plus one map).
- **Docs.** `level:docs` writes per-map folders. Each map has its own OpenSpec maps and metrics.

### D3. The second map: three settings and the recommendation

The rule: an original layout, names and landmarks; only general lanes-and-mid principles. No
layout is traced from any game, and the review checks this as an explicit item. Sketches are in
`maps/` and `/Users/bob/nooks-media/second-map-plan/`.

| | A. Branch-Line Halt (recommended) | B. Sandstone Hill Town | C. Clockmaker's Workshop |
|---|---|---|---|
| Pitch | A small country railway halt at night: platform, waiting hall, ticket office, café, luggage and parcels rooms, a boiler cellar, the stationmaster's flat above, and a goods yard | A sun-baked southern hill town: lower street, market square with a well, rooftop walk, cistern, bell tower | An old clock-and-toy workshop in a narrow town house, four floors round a tall stairwell |
| Lanes | Three east-west lanes (platform, hall, staff corridor) plus a sunken flank (track bed) | Terraces (street, square, rooftops) | Front shop, workbench room, back stair; the stairwell is a vertical mid |
| Floors | Cellar, track bed, ground, upper | Cistern, street, square, rooftops, tower | Cellar, shop, toy room, gear loft |
| Mechanisms | Lift, dumbwaiter, conveyor, two see-saws, trapdoor, chute, turntable, swinging hoist | Well bucket (lift), water wheel (rotating), awning see-saws, laundry pulley, grain chute | Counterweight lift, gear platforms, pendulum, toy-train loop, cuckoo trapdoor |
| For | Lanes come naturally; real rooms give dense hiding; mechanisms belong in a station; night is a clear contrast with grandma's afternoon | Bright and open, very different from the house; the owner's own idea | The richest mechanics; compact |
| Against | Night lighting is new art work | Mostly outdoors: wide sight lines, weak hiding, a new outdoor lighting set and sky, heavier on phones | Almost everything rotates, which our box physics does not model; hard to read on a phone; close to the house in mood |

**Recommendation: A, the Branch-Line Halt** («Полустанок»).
- Only one of its mechanisms rotates (the turntable), and D7 models it with axis-aligned pieces.
- Its rooms keep the hiding density that makes the house work.
- B fits a third map once outdoor lighting exists.

### D4. The halt layout

The halt is drawn on a 36 m grid and compressed east-west to 27 m. The play space is x 0-27 m and
z -3 to 18 m, plus a goods yard of 27 x 10 m in LG.

| Floor | y | Zones |
|---|---|---|
| Cellar | -3.0 | boiler room, coal store (M+); cold store (L and LG) |
| Track bed | -0.9 | the sunken track bed along the platform (M+) |
| Ground | 0 | platform; waiting hall; ticket office; café; café kitchen; staff corridor (S); platform ends, luggage room, parcels room (M+); goods yard and shed (LG) |
| Upper | 3.6 | parlour, bedroom, clock gallery over the hall, flat kitchen (L) |

**Lanes, from north to south:**
- **North lane: the platform.** Long and exposed. Canopy pillars, benches, a luggage trolley and
  milk churns break it up, so no open sight line at mouse eye height is longer than about 7 m.
- **Mid: the waiting hall.** The landmark is the iron stove, with bench rows on both sides. The
  seeker spawns here. Four doors open onto the platform, and one each to the ticket office, the
  café and the corridor.
- **South lane: the staff corridor.** A 2 m wide choke with the parcel conveyor running west
  along it.
- **Flank (M+): the track bed.** It is 0.9 m below the platform, reached by ramps at both ends
  and one-way drops from the platform edge.

**Connectors:**
- the ticket hatch (a mouse-only gap from the office to the hall);
- the café counter gap;
- the luggage–parcels door;
- the boiler stair (corridor to the cellar).

**Loops:**
1. Platform → hall → corridor → ticket office → platform (S).
2. Track bed ↔ platform by the end ramps and the drops (M).
3. Ground ↔ cellar: the boiler stair, the lift and the trapdoor (M).
4. Ground ↔ upper: the flat stair from the ticket office, the lift, the dumbwaiter, and the
   gallery drop and mail chute back down (L).
5. Yard ↔ building by three doors and the turntable (LG).

**Choke points** are the 1 m doors, the corridor and the lift. Mouse-only gaps give hiders a way
round every choke; the cat always has a longer walking way round.

**Holes and spawns:**
- **Holes** (six, on all four floors): platform west, café kitchen, track bed, coal store,
  bedroom, yard.
- **Seeker spawn:** in the hall, by the south door.
- **Hider spawns:** on the platform middle and in the café. They are never on a mechanism.

**Tiers** (sketch metrics from `layout/gen-plan.mjs`, `layout/metrics.md`, with the
redesign-house-level tour model):

| Tier | Players | Seek | Floor area | Hide spots (obvious/clever/risky) | Mechanisms | Seeker tour | Spare | Carry to the nearest hole |
|---|---|---|---|---|---|---|---|---|
| S | 2-5 | 120 s | 300 m² | 27 (10/12/5) | conveyor, platform see-saw | 91 m, 63 s | 47% | 11.3-15.6 m |
| M | 6-8 | 150 s | 615 m² | 41 (15/18/8) | + lift (cellar), trapdoor, track see-saw | 186 m, 113 s | 25% | 10.5-19.1 m |
| L | 9-10 | 200 s | 852 m² | 50 (17/22/11) | + lift (upper), dumbwaiter, chute | 265 m, 150 s | 25% | 10.5-29.0 m |
| LG | 9-10 | 200 s | 969 m² | 49 (17/20/12) | + dumbwaiter, turntable, hoist | 267 m, 149 s | 25% | 10.5-29.0 m |

- **S has room to spare.** The blockout may add up to 8 S spots, which adds about 12 s to every
  tier's tour. Spots added in S also appear in M, L and LG, so each larger tier then sheds one
  spot of its own to stay at 25% or more.
- **LG shed cheese.** Its nearest hole is the café kitchen through the kitchen gap, 11.6 m in
  the sketch. The blockout must keep that carry at 10 m or more.
- The sketch model does not replace the validator. The blockout re-measures everything with
  `level:check` (D9).

**Sketches:**
- `maps/halt-tier-S.svg`, `-M`, `-L`, `-LG`: a top-down view per floor with lanes, doors, gaps,
  drops, mechanisms, spots, cheese, holes and the routed carry to the nearest hole;
- `maps/halt-mechanisms.svg`: side views of every mechanism, to scale with both bodies;
- `maps/option-b-sandstone-town.svg` and `maps/option-c-clockmakers-workshop.svg`.

The PNGs are in the media folder.

### D5. Hide spots, props and cheese

- **Spot quality.** The house's mix holds: about a third obvious, two fifths clever, a quarter
  risky.
- **Disguise props** use the existing kinds, with new variants in the halt's look. The rule is at
  least 4 of each kind in S and at least 9 of each in the whole map. Planned:
  - mug 12 (café, hall benches, flat);
  - jar 22 (café shelf, larder, lost property, cold store);
  - slipper 9 (boot rack, bedroom, staff lockers);
  - book 13 (ticket rack, lost property, luggage, parcels);
  - cactus 10 (platform tubs, ticket window, gallery planters, yard).
- **Cheese** per tier: 4 (S), 6 (M), 9 (L) and 9 (LG). Every carry is 10-40 m walked to the
  nearest hole. Rides (lift, dumbwaiter, conveyor, turntable) may be part of a carry, but each
  carry spends at most 15 s riding. The trapdoor never is, because it needs the lever.
- **Risky spots reached by a mechanism** (the canopy beam by the see-saw, the turntable bridge,
  the shed loft by the hoist) always have a walking or dropping way out (D9).

### D6. The mechanisms

| # | Mechanism | Where (tier) | Bodies | Drive | Numbers |
|---|---|---|---|---|---|
| 1 | Luggage lift | luggage room ↔ coal store (M); + bedroom (L) | cat, mouse, carrier, disguised | trigger: call plates and the Use button at each stop, and inside the cage | cage 1.4 x 1.4 m; 0.9 m/s; doors close 1 s before moving; 4 s dwell; shaft gated at every floor while the cage is away |
| 2 | Dumbwaiter | café ↔ cold store (L, LG); + flat kitchen (L) | mouse, carrier | trigger: a pull-cord plate | box 0.6 x 0.6 x 0.5 m (the cat does not fit); 0.8 m/s; 3 s dwell |
| 3 | Parcel conveyor | staff corridor (S) | all walkers | schedule: always on | 8.4 x 0.9 m at 0.45 m; 0.8 m/s west; a surface velocity on static boxes |
| 4 | Platform see-saw | platform west (S) | all walkers | trigger: standing 0.3 s on the high end | plank 2.4 x 0.5 m on a 0.45 m fulcrum; ends at 0.0 and 0.9 m; tips in 0.5 s; the raised end meets the canopy beam |
| 5 | Track see-saw | track bed (M) | all walkers | as above | the raised end meets the platform lip (a second way up from the flank) |
| 6 | Trapdoor | luggage room over the coal heap (M) | anyone standing on it falls | trigger: a lever (Use button), 0.6 s telegraph | 1.2 x 1.2 m; open 3 s; 25 s cooldown; 3 m drop onto the soft heap, no stun |
| 7 | Mail chute | clock gallery → parcels sacks (L) | mouse, carrier | static, one way | 0.44 m bore; 4.2 m drop over 5 m; lands on a step-level surface in a room with three exits |
| 8 | Turntable | goods yard (LG) | all walkers | schedule | disc 7 m in a 0.9 m pit; the 1.5 m bridge turns 90° in 3 s every 12 s; aligned, it links the yard, the shed ramp and the pit steps |
| 9 | Swinging crate hoist | goods shed (LG) | mouse, carrier | schedule | a 0.8 m crate swings between the floor and the 1.6 m loft every 8 s (translation only); the cat reaches the loft by a ladder |

- **Telegraphs.** Every mechanism telegraphs before it moves: a lamp on it lights, and the part
  shakes for 0.6 s (the lift: 1 s). Schedules are fixed, so players learn them.
- **The trapdoor.**
  - It is the one "weapon" a mouse gets against the cat: a 3 m fall and a detour of about 12 s
    back up the boiler stair.
  - The telegraph lets an attentive cat step off: 1.2 m takes 0.4 s.
  - The cooldown keeps it from being spammed.

### D7. Mechanisms in the shared sim

- **Data.** A level gains `mechanisms: MechanismDef[]`. Each has:
  - an id, a kind, a zone and a tier gate, and the bodies allowed to use it;
  - its local boxes (cage floor and walls, plank steps, bridge pieces, crate);
  - a drive, of one of two kinds:
    - `schedule`: a period and keyframes, as a function of time since the round's hiding start;
    - `trigger`: states, transitions with durations, triggers (plate, lever, stand-on) and a
      cooldown;
  - a telegraph time;
  - an optional surface velocity (the conveyor).
- **The pose is a pure function** `pose(def, driveState, tMs)`.
  - It uses integer milliseconds, keyframes interpolated linearly, and results rounded to 1 mm
    and 0.1°.
  - From the pose come the mechanism's boxes for that instant:
    - **Translation** (lifts, hoist crate, trapdoor slab): local boxes plus an offset.
    - **See-saws:** 6 step boxes whose heights follow the tilt. Steps are 0.15 m, so the 0.3 m
      step-up walks them.
    - **Turntable:** the bridge is a chain of 9 axis-aligned squares (0.6 m) along its rotated
      axis, so it is continuous at every angle. The disc and the pit rim are static.
- **Triggered state** lives in the round state as `mechs[id] = { state, since }`. It is written
  only on a trigger, which keeps storage writes bounded by the cooldowns (the lift at most about
  15 per minute). A restored room recomputes poses from it.
- **Carry rule.**
  - A walker supported by a mechanism box at the start of a step moves with it first: the change
    in its pose over the step (for the turntable, the rotation of the walker's position about the
    centre). Then the walker's own movement is applied.
  - The conveyor adds its surface velocity to the walker's input instead.
  - The camera yaw is never rotated.
- **No crushing.**
  - Vertical movers move only inside gated shafts.
  - Horizontal movers (the crate and the bridge) push a non-rider out along their motion. A rider
    is never pushed into a wall, because the validator requires 0.6 m of clearance round every
    swept volume (D9). If a push still fails (a desync), the body moves to the nearest free
    standing cell, which is the same recovery as a position resync.
- **Line of sight and the net** test the mechanism boxes at the current pose, the same as static
  boxes. Mechanism boxes stay out of the static broadphase grid: at most 60 of them are tested as
  a separate list.

### D8. Determinism, golden runs, sync and prediction

- **Determinism.**
  - Poses depend only on the level data, the round's start time, the trigger log
    (`mechs[id]`) and the current tick time, all integers.
  - Rounding to 1 mm absorbs last-bit differences in `Math.cos`/`Math.sin` (only the turntable
    and the hoist use them). Golden hashes are already pinned per Node major version.
  - Bot rounds on the halt replay exactly from recorded inputs plus trigger events. A trigger
    event is an input like any other.
- **Clock.** Clients already estimate server time (`net/clock.ts`). Scheduled mechanisms need no
  traffic: every client computes their pose from server time.
- **Trigger events.**
  - The server sends `{ t: "mech", id, state, since }` when a trigger fires.
  - `since` is the trigger time plus the telegraph (at least 600 ms), so every client gets the
    event before the motion starts at any normal latency: nobody sees a pop.
  - The room view carries all `mechs` for joiners and reconnects.
  - Traffic is at most one event per mechanism per cooldown. Nothing is sent per tick.
- **Local prediction.**
  - The client runs `stepWalker` with the mechanism boxes at its estimate of server time, so a
    rider moves smoothly with the lift or the bridge.
  - It uploads world positions, as today.
- **Server checks.**
  - When the walker stood on, or within 0.3 m above, a mechanism at the previous or the new
    upload, `checkMove` credits that mechanism's displacement over the interval (horizontal and
    vertical, including the conveyor's surface velocity).
  - Clock error over 100 ms is a few centimetres at 0.9 m/s, well inside the 0.3 m budget.
  - Anything else still fails and is corrected, as today.
- **Remote players.**
  - Snapshots add `on: mechId` and a mechanism-local position for riders.
  - The client interpolates riders in the mechanism's own space and maps them to the world with
    its own pose. Riders then stick to the platform instead of trailing it by the 100 ms
    interpolation delay.
- **Visibility.** Role-based visibility is unchanged. `on` is sent only where the position
  itself is sent.

### D9. The validator, free space, reachability, stamps and bots

- **Key poses.** Each mechanism declares its key poses:
  - lift: each stop;
  - dumbwaiter: each stop;
  - see-saw: both rests;
  - trapdoor: closed and open;
  - turntable: the 4 aligned angles and the 45° midway angle;
  - hoist: both ends and the middle;
  - conveyor: static.
- **Independent mechanisms.**
  - The validator checks that the swept volumes of any two mechanisms are at least 2 m apart.
  - Each mechanism is then validated pose by pose with the others at rest. The cost is the
    static run plus the sum of the poses, not their product (about 25 pose runs for the halt in
    L).
  - Each pose run recomputes free space only in the mechanism's region (its bounds plus 3 m) on
    top of the static grid.
- **Reachability** is the static cell graph plus ride edges: boarding region to alighting region
  per stop or aligned angle, for the bodies allowed. Trigger edges (lever, stand-on) need the
  trigger to be reachable by the same body.
- **Catchable at every key pose.** Every hider pose reachable at a key pose must be nettable from
  a seeker cell reachable at that pose, which is the existing rule applied per pose.
- **No permanent safety.** Between key poses a mechanism is moving. A mechanism may hold a rider
  out of every seeker's reach for at most 4 s per cycle (the lift between floors; the bridge
  mid-turn), and every cycle has a catchable pose.
- **No traps and two ways out:**
  - Every place reached by a mechanism has a walking or dropping exit that does not need it.
  - Landing zones of one-way parts (the chute, the trapdoor, the drops) have two exits.
  - No zone is reachable only by a mechanism, except mouse-only bonus spots that have a drop out.
- **Clearance.** There is at least 0.6 m round every horizontal swept volume, and no pinch
  against walls.
- **Carries** may use rides. The 10-40 m rule counts walked metres, with at most 15 s of riding.
- **Stamps.**
  - The mechanism source (`mechanisms.ts`, the pose and carry code) joins the physics stamp
    sources.
  - Mechanism definitions are part of the level hash.
  - The stamp records the key-pose results.
- **Time budget.** For each halt tier, the rules time stays within 1.5 times the house's time for
  the same tier (house L: 20 min; halt L target: 30 min or less). Each CI job stays under 60
  minutes.
- **The bot contract** gains structural mechanism checks:
  - ids, gates and allowed bodies;
  - schedules with a positive period and dwell;
  - a trigger time at least as long as the telegraph;
  - board and alight nodes in the right zones.
- **Bot navigation.**
  - Nav moves gain `ride` (with `mech`, a board node and an alight node) and `use` (a lever or
    plate).
  - The planner costs a ride as the wait until the next boardable time plus the travel. For
    schedules the wait is exact; for triggers it is the call and travel time.
  - The driver walks to the board node, waits until the pose is at the stop and the doors are
    open, steps on, holds still and steps off at the target.
  - Bots perceive mechanism boxes at the current pose through the shared line of sight.
- **Bot tactics:**
  - Mouse bots on normal and hard pull the trapdoor lever when the cat stands on the trapdoor.
  - Seeker bots on hard avoid the trapdoor when a mouse is near the lever.
  - Bots never ride the dumbwaiter while disguised.

### D10. The cat, mice, carriers, disguised hiders and ghosts

| | Lift | Dumbwaiter | Conveyor | See-saws | Trapdoor | Chute | Turntable | Hoist |
|---|---|---|---|---|---|---|---|---|
| Cat (seeker) | rides | no (does not fit) | rides | tips, rides | falls; pulls the lever | no (does not fit) | rides | no (ladder to the loft) |
| Mouse | rides | rides | rides | tips, rides | falls; pulls the lever | slides | rides | rides |
| Carrier | rides | rides | rides (slowed going east) | rides | falls, keeps the cheese | slides | rides | rides |
| Disguised hider | rides | no | rides (a moving prop is a tell) | rides | falls | no | rides | no |
| Ghost | passes through | passes through | passes through | passes through | - | - | passes through | passes through |

- **Catching on a mechanism** works as anywhere else. The net and line of sight test the current
  pose.
- **Mousetraps** (room economy) cannot be placed on mechanisms. A held hider on a mechanism keeps
  its anchor in the mechanism's own space.
- **The cat and the trapdoor:**
  - The cat falls with no stun and walks back by the boiler stair (about 12 s).
  - The telegraph and the lever's visible throw give a fair warning.
  - The lever has a 25 s cooldown and can be pulled by any walker, so the cat can also use it
    against mice.
- **Ghosts:**
  - Mechanisms are interactive objects for prank targeting. A prank rattles a mechanism (shake
    and lamp flicker) but never moves, stops or triggers it.
  - Ghosts fly through mechanism boxes and never ride them.
- **Spawns** are never on a mechanism. Seeker and hider spawns keep at least 3 m from any swept
  volume.

### D11. Mobile controls

- **Riding needs no input.** Walk on, stand, walk off. Joystick input stays camera-relative, and
  the camera does not turn with the turntable.
- **A contextual «Use» button** (E on a keyboard) appears within 0.8 m of a lever or a call
  plate.
  - On touch it takes the slot of the cheese button when no cheese action is available. For the
    seeker it sits above the jump button. It is at least 48 px.
  - Call plates also fire when stood on for 0.5 s, so a phone player never needs a third thumb
    to call the lift.
  - The trapdoor lever needs the button, because pulling it is a decision.
- **Telegraphs** are visible at phone size: a bright lamp on the mechanism and a shake. Conveyor
  belts show moving arrows. Lift doors show the next departure as a small dial.
- **Reduce motion.** With the system setting on, mechanisms skip the shake and keep only the
  lamp.

### D12. Performance budget

- **Phone (reference device as in `player-controls`).** The existing requirement holds on the
  halt: a median of 30 fps or more and fewer than 5% of frames over 50 ms, with 10 players over a
  3-minute round. Budgets:
  - **Mechanisms:** at most 9 per map and at most 8 active per tier.
  - **Dynamic boxes:** at most 60 in total.
  - **Pose, carry and dynamic collision:** at most 0.3 ms of script per frame.
  - **Draw calls:** at most 15 more than the static map (one merged mesh per mechanism).
  - **Shadows:** no dynamic shadows. Mechanisms get blob shadows, and the baked lighting
    excludes them.
  - **Triangles:** at most 3,000 per mechanism.
  - **Halt art pack:** at most 1.5 MB in the level category.
- **Durable Object.**
  - Mechanism poses cost O(mechanisms) per tick. Carry and checks cost O(players).
  - The full-loop benchmark runs on the halt too and keeps `onTick` p99 under 12 ms.
  - Storage writes happen only on triggers, bounded by the cooldowns.
- **Bandwidth.** Only trigger events and the `on` field for riders are added.

### D13. Art list for the 3D artist

S first. Every piece has collision as boxes in the level data, and the art follows the boxes
(`rich-house-art` rules). Each piece needs:
- night materials: a warm lamp pool, moonlight and a dark-blue ambient;
- an atlas shared within the map pack.

1. **Structure kit:**
   - brick and plaster station walls with doors and windows;
   - the platform edge with a lip;
   - the canopy with cast-iron pillars;
   - track, sleepers and ballast;
   - the buffer stop and the end ramps;
   - the ticket window and the hatch;
   - the cellar walls and the boiler stair;
   - the flat interior walls;
   - the gallery rail.
2. **Platform and hall (S):**
   - benches;
   - the iron stove (the landmark);
   - the newspaper stand and the lost-property shelves;
   - the umbrella stand and the potted palm;
   - the luggage trolley with cases, milk churns, the penny weighing machine and flower tubs;
   - the timetable board and the platform lamps.
3. **Ticket office, café and kitchen (S):**
   - the desk, the safe, the ticket rack, the waste basket and the coat rack;
   - the café counter with a glass case, café tables and chairs, the cake stand and the jar
     shelf;
   - the range, the sink, the larder and flour sacks;
   - lockers and the boot rack.
4. **M additions:**
   - trunks and a suitcase stack, the luggage cage;
   - pigeonholes, mail sacks and the sorting table;
   - the boiler with pipes and gauges, the coal bin, the coal heap and scuttles.
5. **L additions:**
   - parlour armchair, bed, wardrobe, dresser and kitchen table;
   - the clock case with a large clock face (the gallery landmark);
   - rail planters;
   - milk crates and the cheese rack (the cold store).
6. **LG additions:**
   - the goods wagon (mice pass underneath);
   - crates, the water crane, the coal heap and the signal box;
   - the shed with a workbench, a tool shelf, a loft and a ladder.
7. **Mechanisms** (separate meshes, one merged mesh each):
   - the lift cage and shaft gates;
   - the dumbwaiter box and shaft;
   - the conveyor belt (scrolling UV);
   - two see-saw planks and fulcrums;
   - the trapdoor, its lever and its telegraph lamps;
   - the mail chute;
   - the turntable disc, pit and bridge;
   - the hoist crate, rope and pulley;
   - call plates.
8. **Prop variants** (existing kinds): enamel and tin mugs, ticket and timetable books,
   preserve and sweet jars, a cactus in a tin, felt slippers.
9. **Mood:** a night sky with a moon, a distant signal light, light mist over the track bed.

The 3D artist's needs list per zone follows the house's `art-needs.md` format and is written in
the blockout task (`tasks.md` 4.6).

### D14. Work split and order

| Package | Owner | Depends on | Output |
|---|---|---|---|
| P1 Map choice and the N-map pipeline | programmer and UI | approval | registry fields; `setLevel`; «Random»; solo map; per-map stamps; CI matrix; art pack split; lobby and solo pickers |
| P2 Mechanism engine | programmer | approval | shared poses and carry; movement credit; trigger state and events; prediction and rider interpolation; validator key poses and ride edges; bot ride and use moves; a small test level with one of each mechanism |
| P3 Halt blockout | level designer | P2 | the halt as level data, S → M → L → LG, `level:check` green per tier, sketches replaced by generated maps, the art needs list |
| P4 Halt art | 3D artist | P3 per zone (S first) | the map pack per D13 within budget |
| P5 UI for mechanisms | UI | P2 | the Use button, telegraph indicators, the lift dial, the map name reveal, the map preview |
| P6 Playtests and release | everyone | P1-P5 | playtests in all tiers on desktop and phone, tuning, golden pins, owner approval to make the halt public |

P1 and P2 run in parallel. P1 can ship alone; the halt stays hidden (`public: false`) until P6.

## Risks / Trade-offs

- [Prediction jitter while riding] → Riders are interpolated in mechanism space, and the movement
  credit is generous. The test level covers it before the halt exists.
- [Validator time grows with poses] → Mechanisms are independent with regional free space, and
  the budget is 1.5 times the house's. If a tier is over budget, it splits into two CI jobs by
  key-pose groups.
- [Motion sickness on the turntable] → The camera yaw never rotates. Turns are slow (90° in 3 s)
  and telegraphed.
- [The trapdoor feels unfair to the cat] → 0.6 s telegraph, no stun, a 25 s cooldown, and the cat
  can use it too. Playtests decide whether to keep it in M.
- [Night lighting costs art time and phone frames] → Baked lighting, blob shadows and one point
  light per zone at most. The S zones are done first and measured on the reference phone.
- [Originality] → An explicit review item: no layout, name or landmark from an existing game. The
  layout comes from the lanes-and-mid principles in D4 and the station program.
- [Shared physics changes restamp every map (about 1 h each)] → Per-map parallel stamping and CI
  jobs.

## Migration Plan

- **Additive throughout.** The house stays the default. Old rooms have no `nextLevel` and keep
  the house.
- **The halt ships hidden** (`public: false`) and is reachable only by the dev `?level=` parameter
  until the owner approves it.
- **Rollback:** mark the halt non-public. Rooms whose next map is the halt fall back to the
  default at the next round start.
- **No production deploy** without the owner's approval.

## Open Questions

- The final display name in both languages. The working name is "Branch-Line Halt" /
  «Полустанок»; the owner may rename it without changing the plan.
