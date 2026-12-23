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

### Requirement: A yard outside the windows
Clear windows and glass roofs of the house SHALL show one shared yard and town under a sky with slow clouds, each window from its own side,
and night in the bedroom. This SHALL NOT add draw calls or change the light in a room, and SHALL NOT show any player.

#### Scenario: Walking past a window
- **WHEN** a player walks past the living room window
- **THEN** the trees in the yard move against the roofs behind them

#### Scenario: Night in the bedroom
- **WHEN** a player looks out of the bedroom window
- **THEN** they see a night sky and lit windows in the town

#### Scenario: Picture of the yard missing
- **WHEN** the picture of the yard cannot be downloaded
- **THEN** the windows show the plain painted panes and the room works as before
