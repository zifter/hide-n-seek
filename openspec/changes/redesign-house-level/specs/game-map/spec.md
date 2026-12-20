# Spec Delta

## MODIFIED Requirements

### Requirement: Gray-box house map
The game SHALL ship one designed house level at mouse scale: a real-size house (rooms about
2.8 m high) whose furniture is the terrain of a tiny mouse, with a cellar, a ground floor, an
upper floor, an attic under the roof, and a garden with a shed (zones listed in the design). Every
room SHALL have at least one landmark, clutter on three height layers (floor, furniture tops up to
1.0 m, shelves up to 1.35 m), and at least three hiding spots of which at least one is not on the
floor.

#### Scenario: Gray box until the art lands
- **WHEN** the level renders without the art change
- **THEN** it shows untextured boxes colored by height band

#### Scenario: Map loads
- **WHEN** a round starts
- **THEN** every client renders the same house layout with the listed areas that are open in
  the round's tier

#### Scenario: Rich rooms
- **WHEN** the level data is validated
- **THEN** every room zone has a landmark and at least three hiding spots, at least one of
  them above the floor

### Requirement: Props and interactive objects
The map SHALL place real instances of each disguise object (mug, slipper, cactus in a pot,
book, jar): at least 4 of each kind in the zones open in tier S and at least 9 of each kind in
the whole level, mostly in clusters. It SHALL mark the interactive objects for ghost pranks: those
props, at least 12 doors and at least 12 lamps, with at least one door or lamp in every zone. These
objects are decorative: they do not block movement or the net.

#### Scenario: Prop spacing
- **WHEN** the level data is validated
- **THEN** every disguise prop stands at least 0.5 m from other decor and at least 6 m from the
  seeker spawn, and every lamp stands at least 0.5 m from every prop and other lamp

#### Scenario: Props rest on a surface
- **WHEN** the level data is validated for a tier
- **THEN** each prop's whole footprint lies on the top face of one surface at the prop's base
  height, and the prop clips no furniture, wall or shelf panel

#### Scenario: Kitchen props
- **WHEN** a hider looks around the kitchen
- **THEN** they find real mugs and jars that a disguised hider can blend in with

#### Scenario: Doors do not block
- **WHEN** a door is swinging after a ghost prank
- **THEN** players walk through the doorway and the net passes through it as if it were open

#### Scenario: Small round still has every disguise
- **WHEN** a round runs in tier S
- **THEN** at least 4 real props of each disguise kind stand in the open zones

### Requirement: Cheese spots and mouse holes
The map SHALL define 8 cheese spots in exposed, varied places (at least one at floor level,
at least three on furniture tops, at least one in the garden or shed) and 2 mouse holes on different
floors, both in zones open in every tier. Each tier SHALL have at least 5 cheese spots in its open
zones. Every cheese spot SHALL be visible from at least one doorway of its zone, and its carrier
routes SHALL follow the route rule in the scenarios below (both holes reachable, 10-40 m to the
nearest).

#### Scenario: Carrier route
- **WHEN** a carrier, who cannot jump, leaves any cheese spot by any edge they can drop from
- **THEN** they can reach either mouse hole by walking, stepping up at most 0.3 m,
  dropping down and passing mouse-only gaps

#### Scenario: Route length check
- **WHEN** the level data is validated for each tier
- **THEN** every open cheese spot's shortest carrier route to its nearest hole, over every
  legal pickup position within the pickup range and every exit, checked with the shared
  physics, is between 10 m and 40 m

#### Scenario: Distance check
- **WHEN** the level data is validated
- **THEN** the old 8 m straight-line minimum between cheese spots and holes no longer applies
  (it ignores floors); the route length check above replaces it

#### Scenario: Cheese only in open zones
- **WHEN** the server places the 3 cheese pieces in a tier S round
- **THEN** it picks only among the cheese spots in tier S zones

### Requirement: Spawn points
The map SHALL define one seeker spawn point in the hall and at least 12 hider spawn points,
all in zones open in every tier. At round start, the server SHALL assign each hider a
distinct hider spawn point.

#### Scenario: Ten players
- **WHEN** a round starts with 9 hiders
- **THEN** each hider spawns at a different hider spawn point inside a tier S zone

## ADDED Requirements

### Requirement: Play area scales with player count
The level SHALL define three play-area tiers chosen by the number of players in the round when
the hiding phase starts: tier S for 2-5 players (ground floor and cellar), tier M for 6-8
players (adds the landing, bedroom and spare room), and for 9-10 players either tier L (adds
the bathroom, sewing room and attic) or tier LG (adds the garden and shed), alternating by round
number. Zones that the tier does not open SHALL be closed by solid gates that block movement and
line of sight for players.

#### Scenario: Four players
- **WHEN** a round starts with 5 players
- **THEN** the stair door and the exterior doors are closed and nobody can walk upstairs or
  into the garden

#### Scenario: Ten players alternate wings
- **WHEN** two consecutive rounds start with 10 players
- **THEN** one round opens the attic wing (tier L) and the other the garden and shed (tier LG)

#### Scenario: Ghosts ignore gates
- **WHEN** a ghost flies toward a closed zone
- **THEN** it passes the gate, and its pranks there have no effect on players

### Requirement: Gates cannot be bypassed
A gated stair or room SHALL NOT be enterable from the side: no hop from any surface next to a
gated stair, and no mouse-only passage, SHALL lead into a zone that the round's tier closes.

#### Scenario: No side entry onto a gated stair
- **WHEN** a hider in a tier S round hops from the cellar stair or a nearby surface toward the
  main stair above its closed door
- **THEN** the enclosing wall stops them

### Requirement: Tier fixed for the round
The server SHALL store the tier in the round, send it to clients with the round, and keep it
until the round ends. Client collision, the net preview and server checks SHALL use the same
gates for that tier.

#### Scenario: Player joins mid-round
- **WHEN** a ninth player joins during a tier M round that started with 8 players
- **THEN** the round keeps tier M until it ends

#### Scenario: Gate agrees on both sides
- **WHEN** a hider walks into a closed gate on the client
- **THEN** the server also treats the gate as solid for movement and line of sight

### Requirement: Every reachable spot is catchable
For every place a hider can occupy, including places reachable only by a well-timed jump, thin
rails, lanes of any width and mouse-only spaces, and for each hider body (the mouse and each
disguise prop box; there is no crouching), there SHALL be a place the seeker can stand,
reachable by walking, steps and hops of at most 0.5 m, from which the shared net sweep
catches that body there.

#### Scenario: High shelf
- **WHEN** a hider stands on a 1.35 m pantry shelf
- **THEN** the seeker can step onto the step ladder and catch them from there

#### Scenario: Disguised hider on a shelf
- **WHEN** a hider disguised as a jar stands on the bottom pantry shelf
- **THEN** the seeker catches the jar box with the net from the pantry floor

#### Scenario: Validator rejects a safe spot
- **WHEN** a level change creates a standable spot that no seeker position can sweep
- **THEN** the level check fails in CI and names the spot

### Requirement: Clearances and out-of-reach heights
Gaps under furniture SHALL be either lower than the mouse (0.36 m; the validator measures this
as no free space for the mouse body) or at least 0.45 m high, unless no point under them is more than 0.6 m from an open edge. Surfaces meant to be out of reach SHALL
be more than 1.05 m above every neighbouring standable surface.

#### Scenario: Under the bed
- **WHEN** a hider hides in the middle of the space under the bed (0.45 m clearance)
- **THEN** the seeker at the edge of the bed catches them with the net

#### Scenario: Shelf top out of reach
- **WHEN** a hider on the top pantry shelf (1.35 m) jumps toward the shelf unit's top (2.5 m)
- **THEN** they cannot reach it

### Requirement: No traps and two ways out
Every zone SHALL have at least two exits a hider can use (doors, arches, mouse-only gaps or
one-way drops). Every one-way drop SHALL land on a surface a carrier can leave without
jumping, in a zone with at least two exits. In every tier, a hider SHALL be able to get from
any reachable place to any other reachable place.

#### Scenario: Laundry chute
- **WHEN** a hider drops down the laundry chute from the bathroom
- **THEN** they land on the laundry heap in the mudroom and can walk out through two doors

#### Scenario: Connectivity check
- **WHEN** the level data is validated for each tier
- **THEN** the hider movement graph is strongly connected

### Requirement: Mobile-friendly traversal
Routes a carrier or disguised hider needs SHALL use only steps of at most 0.3 m rise and
drops. No route SHALL require a rise of more than 0.55 m or a horizontal gap of more than
0.8 m. Landing surfaces on designed routes SHALL be at least 0.40 by 0.40 m. Mouse-only
gaps SHALL be 0.40-0.44 m wide (passable for a mouse, not for the seeker) and have an entry
at least 0.8 m wide that guides a player into them.

#### Scenario: Phone player enters a mouse gap
- **WHEN** a phone player pushes the joystick toward a mouse-only gap at an angle
- **THEN** the walls slide the mouse into the gap without a precise alignment

#### Scenario: Seeker blocked by a mouse gap
- **WHEN** the seeker walks into the crack behind the kitchen dresser
- **THEN** the seeker is stopped and the net can still reach through the crack

### Requirement: Level description
The level SHALL be described by one versioned level definition with world-space positions,
in the format of design D10 (zones with disjoint 3D bounds and neighbours, furniture instances
with art and collider links, openings, spots with bot and art fields, and a directed navigation
graph). It SHALL be compiled into the map geometry used by client collision, the client's net
preview and server line of sight.

#### Scenario: Same geometry everywhere
- **WHEN** the level is compiled for a tier
- **THEN** the client and the server use the identical list of boxes, including closed gates

#### Scenario: Every node in one zone
- **WHEN** the level data is validated
- **THEN** every nav node and spot lies in exactly one zone and zone neighbours are symmetric

### Requirement: Level check in CI
An automated level check SHALL run in CI, verify the requirements of this capability with the
shared physics and exact geometry, and record the level hash. The compiled level SHALL stay
within 1,500 collider boxes per tier.

#### Scenario: Collider budget
- **WHEN** the level is compiled for tier L
- **THEN** it produces at most 1,500 collider boxes

#### Scenario: Thin lane is sampled
- **WHEN** a level change leaves a 0.08 m wide lane where a hider can stand
- **THEN** the level check samples that lane and checks that it is catchable
