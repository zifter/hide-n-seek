# Spec Delta

## ADDED Requirements

### Requirement: Halt tier S art
Every instance of the halt's tier S SHALL have art in the shared toy-diorama style, built at its
collider size, and the dressed halt SHALL pass the level art checks (bounds within 5 cm of the
union of colliders, gaps on every navigation move, false openings and sightlines) at Low, Medium
and High.

#### Scenario: Every instance has art
- **WHEN** the halt is dressed
- **THEN** no instance is drawn as a collider placeholder box

#### Scenario: Art on the collision
- **WHEN** the level art checks run on the dressed halt
- **THEN** they report no issue

### Requirement: Night lighting by mood
A level whose zones have night moods SHALL be lit as night: a dark-blue sky and fog, a cool
moonlight, a dim ambient and warm lamp pools; lamps SHALL use their own art when the catalog has a
ceiling lamp for their art id.

#### Scenario: Halt at night
- **WHEN** a round starts on the halt
- **THEN** the platform is lit by moonlight and the indoor rooms by their warm lamps

### Requirement: Openings visible in the wall art
Mouse gaps in walls SHALL be open in the wall art, so a passage the collision allows never looks
like a solid wall.

#### Scenario: Ticket hatch
- **WHEN** a mouse looks at the ticket hatch from the hall
- **THEN** it sees an opening into the ticket office

### Requirement: Moving belt surface
A belt's top SHALL show slats and arrows that move at its surface velocity and in its direction.

#### Scenario: Riding west
- **WHEN** a player watches the parcel belt
- **THEN** its slats move west at 0.8 m/s, the speed a rider is carried
