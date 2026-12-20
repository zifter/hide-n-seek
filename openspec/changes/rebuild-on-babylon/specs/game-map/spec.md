## ADDED Requirements

### Requirement: The flat, the first map
The game SHALL ship one map at first: the flat, one floor of about 14 x 10 m at mouse scale with a
kitchen, a living room and a hall. Furniture SHALL give mice places to hide under, behind and on top
of, with at least two levels of climbing reachable from the floor by walking and jumping.

#### Scenario: Map loads
- **WHEN** a round starts
- **THEN** every client renders the same flat with the kitchen, the living room and the hall

#### Scenario: Climbing
- **WHEN** a mouse jumps from the floor onto a chair and from the chair onto the table
- **THEN** it stands on the table top

### Requirement: Map art placed on the map definition
The map definition SHALL hold the collision boxes and SHALL place each visual asset by id, position
and rotation. Collision SHALL never come from the visual assets. Every visible solid surface a player
can reach SHALL have a collision box, and every collision box SHALL match visible art.

#### Scenario: Art matches collision
- **WHEN** a player walks into a piece of furniture they can see
- **THEN** they stop at its visible surface

#### Scenario: Asset not ready
- **WHEN** a placed asset is not accepted yet
- **THEN** the game draws its collision boxes in a flat placeholder material and the round plays normally

## MODIFIED Requirements

### Requirement: Cheese spots and mouse holes
Each map SHALL define at least 4 cheese spots in exposed places and 2 mouse holes. Every mouse hole
is at least 6 m from every cheese spot, and from every cheese spot there is a route to a hole without
jumping or crouching.

#### Scenario: Carrier route
- **WHEN** a carrier, who cannot jump, leaves any cheese spot
- **THEN** they can reach at least one mouse hole by walking, stepping up and dropping down, at the mouse's full height

#### Scenario: Distance check
- **WHEN** the map data is loaded
- **THEN** every cheese spot is at least 6 m from both mouse holes

## REMOVED Requirements

### Requirement: Gray-box house map
**Reason**: The gray-box house was removed with the three.js build; the Babylon.js rebuild starts on
the flat.
**Migration**: See "The flat, the first map". A bigger house returns as a later map (milestone 4).
