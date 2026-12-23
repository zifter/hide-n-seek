## MODIFIED Requirements

### Requirement: Spawn points
The map SHALL define one seeker spawn point and at least 10 hider spawn points, each with a direction to look in. At round
start, the server SHALL assign each hider a distinct hider spawn point and turn it in that direction. There
the hider SHALL see its own mouse from the usual camera distance and at least 3 m of open room ahead.

#### Scenario: Ten players
- **WHEN** a round starts with 9 hiders
- **THEN** each hider spawns at a different hider spawn point

#### Scenario: A start place beside a wall
- **WHEN** a round starts for a hider whose spawn point is beside a wall
- **THEN** the hider's own mouse is in the picture, and the hider looks into the room and not at the wall

#### Scenario: Looking up at the end of the last round
- **WHEN** a player looked at the ceiling as the last round ended and the next round starts
- **THEN** the player looks into the room again
