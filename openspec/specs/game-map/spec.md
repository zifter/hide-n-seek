# game-map Specification

## Purpose

Provides the single playable gray-box level and the geometry that both the client and the
room server use for movement, collision and line-of-sight checks.

## Requirements

### Requirement: Gray-box house map
The game SHALL ship one map: a two-floor house of about 30 x 30 m built from untextured boxes. It has at least a kitchen, a pantry, a living room with a sofa, an attic reached by
stairs, and a garden with bushes. Player avatars are small, so furniture gives cover.

#### Scenario: Map loads
- **WHEN** a round starts
- **THEN** every client renders the same house layout with the listed areas

### Requirement: Props and interactive objects
The map SHALL place at least 4 real instances of each disguise object (mug, slipper, cactus in a
pot, book, jar) where they make sense, and mark the interactive objects for ghost pranks: those
light props, at least 4 doors and at least 4 lamps. Disguise props SHALL stand at least 0.5 m
from other decor and at least 6 m from the seeker spawn. These objects are decorative: they do
not block movement or the net.

#### Scenario: Kitchen props
- **WHEN** a hider looks around the kitchen
- **THEN** they find real mugs and jars that a disguised hider can blend in with

#### Scenario: Doors do not block
- **WHEN** a door is swinging after a ghost prank
- **THEN** players walk through the doorway and the net passes through it as if it were open

### Requirement: Cheese spots and mouse holes
The map SHALL define 8 cheese spots in exposed places (kitchen 3, pantry 2, living room 1, attic
1, garden 1) and 2 mouse holes (living room and attic). Every mouse hole is at least 8 m from
every cheese spot, and from every cheese spot there is a route to a hole without jumping or
crouching.

#### Scenario: Carrier route
- **WHEN** a carrier, who cannot jump, leaves any cheese spot
- **THEN** they can reach at least one mouse hole by walking, stepping up and dropping down, at the mouse's full height

#### Scenario: Distance check
- **WHEN** the map data is loaded
- **THEN** every cheese spot is at least 8 m from both mouse holes

### Requirement: One map definition for client and server
The map geometry used for client collision, the client's net preview, and server line-of-sight and
bounds checks SHALL come from the same versioned map definition, so all of them agree.

#### Scenario: Wall blocks both sides
- **WHEN** a wall blocks movement on the client
- **THEN** the same wall also blocks line of sight in the server's catch validation

### Requirement: Spawn points
The map SHALL define one seeker spawn point and at least 10 hider spawn points. At round
start, the server SHALL assign each hider a distinct hider spawn point.

#### Scenario: Ten players
- **WHEN** a round starts with 9 hiders
- **THEN** each hider spawns at a different hider spawn point

### Requirement: Collision with the map
Walking players SHALL collide with walls, floors, furniture and stairs, can walk up stairs, and cannot leave the map bounds or fall through floors.

#### Scenario: Walking into a wall
- **WHEN** a player walks into a wall
- **THEN** the player stops at the wall or slides along it

#### Scenario: Taking the stairs to the attic
- **WHEN** a player walks up the stairs to the attic
- **THEN** the player reaches the attic floor
