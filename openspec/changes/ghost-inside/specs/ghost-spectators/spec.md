## MODIFIED Requirements

### Requirement: Ghost movement
Ghosts SHALL fly freely in three dimensions, including straight up and down, through furniture and through the walls and
floors between open rooms. They SHALL stay a little inside the open rooms of the map, so that they always see the house.
Ghost movement is not checked against the walking speed limit, but ghosts have their own maximum flying speed.

#### Scenario: Ghost flies through a wall
- **WHEN** a ghost moves into a wall between two open rooms
- **THEN** the ghost passes through it, and sees both rooms on the way

#### Scenario: Ghost flies up to the attic
- **WHEN** a ghost holds the "up" control under an open attic
- **THEN** it rises through the ceiling into the attic and stops below its roof

#### Scenario: Ghost meets a closed room
- **WHEN** a ghost flies toward a room that is not open in this round
- **THEN** it stops 0.2 m before the wall, floor or ceiling and slides along it

#### Scenario: Ghost leaves the map
- **WHEN** a ghost flies toward the map bounds
- **THEN** the ghost stops 0.2 m inside them
