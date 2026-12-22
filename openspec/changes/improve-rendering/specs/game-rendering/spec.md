## ADDED Requirements

### Requirement: Room light
The scene SHALL be lit by image-based light from a room environment, a key light that reaches every
room, and sunlight that enters only through the map's windows. If the environment cannot be loaded, the
room SHALL still be lit.

#### Scenario: Sun in the kitchen
- **WHEN** a player looks at the kitchen floor below the window
- **THEN** the sunlight falls on it in the shape of the window panes and nowhere behind a wall

#### Scenario: Environment missing
- **WHEN** the environment file fails to download
- **THEN** the game starts and every room is lit

### Requirement: Stable shadows
Shadow edges of things that stand still SHALL NOT move or flicker when players move.

#### Scenario: Mouse running past a table
- **WHEN** a mouse runs across the room
- **THEN** the shadow edge of the table stays where it is

### Requirement: Fair brightness
Light intensity, exposure and colour grading SHALL be the same on every graphics level, and no level
SHALL make a hiding place clearly darker than another level does.

#### Scenario: Two levels side by side
- **WHEN** a mouse under the kitchen table is seen from the same spot on the lowest and the highest level
- **THEN** it is about equally bright and equally easy to see on both
