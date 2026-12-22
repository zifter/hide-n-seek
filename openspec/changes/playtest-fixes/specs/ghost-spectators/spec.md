## MODIFIED Requirements

### Requirement: Ghost movement
Ghosts SHALL fly freely in three dimensions, including straight up and down, pass through inner walls
and furniture, and stay a little inside the map bounds, so that they never look out of the house.
Ghost movement is not checked against the walking speed limit, but ghosts have their own maximum
flying speed.

#### Scenario: Ghost flies through a wall
- **WHEN** a ghost moves into an inner wall
- **THEN** the ghost passes through it

#### Scenario: Ghost flies up to the attic
- **WHEN** a ghost holds the "up" control
- **THEN** it rises through every ceiling inside the map, an attic's floor too, and stops below the top of the map,
  where it still sees the rooms

#### Scenario: Ghost leaves the map
- **WHEN** a ghost flies toward the map bounds
- **THEN** the ghost stops 0.2 m inside them
