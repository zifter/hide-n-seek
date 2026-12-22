## ADDED Requirements

### Requirement: Seeker bot notices a moving object
A seeker bot SHALL suspect an object that it sees move or turn, also one that moves after the bot swung
at it. It SHALL be told the place, and nothing else, of a disguised hider's take-off or landing within the
distance a person hears it (a shorter one through something solid), and SHALL go to look there
unless it is after a mouse.

#### Scenario: Hop in view
- **WHEN** an object hops in the seeker bot's view for longer than its reaction time
- **THEN** the bot goes for it and swings at it

#### Scenario: Turning in view
- **WHEN** an object in the seeker bot's view turns by more than 10 degrees
- **THEN** the bot suspects it; an object that merely stands at an odd angle is no clue

#### Scenario: Hop behind its back
- **WHEN** a disguised hider hops 3 m behind the seeker bot
- **THEN** the bot comes to look at that place, and suspects an object standing there

#### Scenario: Hop far away
- **WHEN** a disguised hider hops in another room, out of hearing
- **THEN** the seeker bot does not react

### Requirement: Mouse bots as objects
A mouse bot SHALL pick an angle for its object that looks natural, along the furniture and a little off,
where it fits, and SHALL NOT jump or turn while disguised.

#### Scenario: Bot becomes a book
- **WHEN** a mouse bot turns into a book beside a wall
- **THEN** the book lies roughly along or across the room, not into another object, and does not move until the bot is a mouse again
