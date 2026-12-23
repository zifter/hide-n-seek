## ADDED Requirements

### Requirement: Rooms move by themselves
Some things in the rooms of the house SHALL move slowly while a player stands still. The movement SHALL depend on time only,
never on a player, and SHALL NOT include the objects a mouse can turn into or anything a player can hide behind.

#### Scenario: A mouse waits in the library
- **WHEN** a mouse stands still in the library for ten seconds
- **THEN** it sees the globe turn and the lamp sway

#### Scenario: Somebody hides behind the washing
- **WHEN** a mouse stands behind a sheet in the boiler room
- **THEN** the sheet hangs still, as it does with nobody behind it

#### Scenario: Reduced motion
- **WHEN** a player has asked for reduced motion
- **THEN** all of these things stand still
