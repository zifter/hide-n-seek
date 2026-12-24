## MODIFIED Requirements

### Requirement: Seeker bot behaviour
A seeker bot SHALL search hiding spots in an order based on spot exposure, distance and its memory
of spots it has checked, SHALL chase and swing at mice it perceives, and SHALL react only to the
observable clues of the shared clue rules. Its net SHALL catch by the same rule as a person's: it looks at the
mouse with an aim error of its difficulty, to the sides and up and down, and follows it until the hoop is down.

#### Scenario: Searching a room
- **WHEN** the seeking phase starts and no mouse is perceived
- **THEN** the seeker bot visits hiding spots, checking each one, instead of standing still or walking randomly

#### Scenario: Chasing a perceived mouse
- **WHEN** a seeker bot perceives a mouse that its net would reach
- **THEN** it swings at it, with the aim error of its difficulty

#### Scenario: A mouse that darts past
- **WHEN** a mouse the bot chases runs past it out of view
- **THEN** the bot turns after it, and swings only once it has it in view again

#### Scenario: A mouse under furniture
- **WHEN** a mouse sits still under a table and shows from 1.4 m but not from 1 m
- **THEN** the bot stops where its net reaches the mouse
