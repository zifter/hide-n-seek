## ADDED Requirements

### Requirement: Skipping the caught moment
A tap, Space or Enter SHALL end the replay of the own catch after its freeze, and SHALL open the results
from 0.4 seconds after the round's end. With reduced motion there SHALL be no freeze and no replay.

#### Scenario: Impatient ghost
- **WHEN** a caught player taps while the replay plays
- **THEN** the ghost view and its controls are there at once

#### Scenario: The host goes to the lobby
- **WHEN** the room returns to the lobby while the replay plays
- **THEN** the lobby shows and nothing of the round stays behind it

#### Scenario: Reduced motion
- **WHEN** a player with reduced motion is caught and the round goes on
- **THEN** the ghost view opens at once

### Requirement: The deciding catch stays visible
The round-end line SHALL darken the scene no sooner than 0.4 seconds after the round ends.

#### Scenario: Last mouse
- **WHEN** the cat catches the last mouse
- **THEN** the cat sees the net and the puff before the scene darkens behind the line
