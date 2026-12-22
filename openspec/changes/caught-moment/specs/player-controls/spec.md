## MODIFIED Requirements

### Requirement: Walking movement with one body height
Walking players SHALL have a fixed walking speed, one body height per role (there is no
crouching), gravity, and a single jump that only starts from the ground. The seeker
SHALL walk at 3.4 m/s and a hider at 3.0 m/s. A mouse SHALL enter a gap under furniture only if the gap is at least as high
as the mouse.

#### Scenario: Gap lower than the mouse
- **WHEN** a mouse walks into a gap under furniture that is lower than the mouse
- **THEN** the mouse is stopped at the edge of the gap

#### Scenario: Under a table
- **WHEN** a mouse walks under a table or cabinet whose gap is at least as high as the mouse
- **THEN** the mouse walks in at its full height, and the seeker, who is taller, cannot follow

#### Scenario: Double jump attempt
- **WHEN** a player presses jump while already in the air
- **THEN** nothing happens

#### Scenario: A chase in the open
- **WHEN** the seeker runs straight after a hider who runs straight away from it
- **THEN** the seeker gains 0.4 m each second
