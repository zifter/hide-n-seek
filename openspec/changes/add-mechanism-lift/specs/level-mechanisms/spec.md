# Spec Delta: level-mechanisms

## ADDED Requirements

### Requirement: Lifts
A lift SHALL move its cage between its stops only after a call, close its doors before it moves,
dwell with open doors at each stop, and never leave an open shaft. A call SHALL be made by standing
on a landing plate or by the use control at a landing or on the cage panel. A repeated call SHALL
change nothing, and a call made while the cage moves SHALL be served next. A body in a closing door
SHALL make the doors open again.

#### Scenario: Calling the lift
- **WHEN** a mouse stands on the upper landing plate while the cage waits downstairs
- **THEN** the cage doors close with a warning, the cage comes up, and the doors open at the upper landing

#### Scenario: Two calls at once
- **WHEN** two players call the lift from both landings at the same moment
- **THEN** every player sees the same cage movement, whatever order the calls arrived in

#### Scenario: Someone in the doorway
- **WHEN** the doors start closing while the cat stands in the doorway
- **THEN** the doors open again and the cage does not move

### Requirement: Riders move with what supports them
A player standing on a moving mechanism SHALL move with it for everyone, including when their
connection pauses, and SHALL keep their own movement relative to it. Leaving it SHALL need no
jump at a stop. Cheese dropped on a mechanism and a player held by a trap on it SHALL move with it.
Riding SHALL never turn the player's camera.

#### Scenario: A rider whose connection drops
- **WHEN** a mouse's connection drops while it rides the lift up
- **THEN** every other player sees the mouse arrive upstairs with the cage, and the mouse reconnects there

#### Scenario: A carrier in the lift
- **WHEN** a hider carrying cheese rides the lift and steps out at the stop
- **THEN** the hider keeps the cheese and needs no jump to leave

### Requirement: Warning before motion
A mechanism SHALL show a warning, a steady lamp with a countdown, for at least one second before
it starts to move, distinct from a ghost's rattle. With reduced motion, the warning SHALL keep the
lamp and the countdown.

#### Scenario: Last step into the lift
- **WHEN** a mouse with 200 ms latency is one step from the cage as the warning starts
- **THEN** the mouse can step in or back before the doors close

### Requirement: No permanent safety on mechanisms
A rider SHALL be within the seeker's reach at every stop, and a mechanism SHALL keep a rider out of
reach for no more than 4 seconds at a time, however it is called. Every place a mechanism reaches
SHALL also be reachable without it.

#### Scenario: Riding back and forth
- **WHEN** a mouse keeps calling the lift to ride between the floors
- **THEN** at each stop the cat at the landing can net the mouse through the open cage

### Requirement: Mechanisms in the level check
The level check SHALL simulate each mechanism over time, including adversarial calls, and SHALL
fail a level where a rider is out of the seeker's reach for more than 4 seconds, where a stop has
no seeker position within net reach, where a closed gate cuts a route, or where a moving part
pinches a rider anywhere along its path.

#### Scenario: A lift trip that is too long
- **WHEN** a level has a lift that travels 6 m between stops at 1.2 m/s
- **THEN** the level check fails and names the lift and the 5 seconds out of reach

### Requirement: Bots use mechanisms
Bots SHALL call, wait for, ride and leave mechanisms by the same rules as players, SHALL choose
another route when a ride is missed and the other route is faster, and SHALL react only to what
they can see.

#### Scenario: A bot misses the lift
- **WHEN** a mouse bot reaches the landing as the doors close
- **THEN** the bot either waits for the next ride or takes the stair, whichever is faster
