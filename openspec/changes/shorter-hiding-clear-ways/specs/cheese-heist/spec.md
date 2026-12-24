## ADDED Requirements

### Requirement: The holes light up for the carrier
From the moment a hider picks a piece up until it is delivered, dropped or lost, that hider SHALL see every mouse hole it may deliver
to: a light at each hole that shows through walls, and a mark with the length of the way there, which waits at the edge of the
screen when the hole is out of view. The hole with the shortest way on foot SHALL stand out.

#### Scenario: Picking a piece up
- **WHEN** a hider picks a piece up
- **THEN** it sees all holes at once, the nearest one brighter, also behind walls and on other floors

#### Scenario: The nearest hole is behind the carrier
- **WHEN** the nearest hole is out of view
- **THEN** its mark waits at the edge of the screen on the side to turn to and still stands out

#### Scenario: The piece is gone
- **WHEN** the carrier delivers the piece, puts it down or is caught
- **THEN** lights and marks of the holes are gone at once

### Requirement: Only the carrier sees the lights
The lights and marks at the holes SHALL be shown to the hider that carries a piece and to nobody else, and never to the seeker.

#### Scenario: Others
- **WHEN** a hider carries a piece
- **THEN** neither the seeker nor another hider is shown a light or a mark at a hole

### Requirement: The lights keep the view free
The lights and marks at the holes SHALL leave free the carrier itself, the mark of the cage and, on a touch screen, the buttons and the
places of the thumbs. They SHALL be readable by day and in the evening, and with reduced motion they SHALL NOT pulse.

#### Scenario: On a phone
- **WHEN** the mark of a hole would be under a button of a touch screen
- **THEN** it is shown beside the buttons, on the same side

#### Scenario: On a very low phone screen
- **WHEN** the screen is only 304 px high
- **THEN** the mark of the nearest hole covers neither the pause button nor the resting stick

#### Scenario: A friend in the cage
- **WHEN** a hole and the cage are in the same direction
- **THEN** the mark of the hole moves aside and the mark of the cage stays where it is
