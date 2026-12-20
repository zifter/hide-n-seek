# Spec Delta: realtime-sync

## ADDED Requirements

### Requirement: Mechanism state sync
The server SHALL send each accepted change of a triggered mechanism to every player with an order
number, early enough that the warning covers normal delivery. Players SHALL ignore older changes.
The room view for joining or reconnecting players SHALL include every mechanism's state.

#### Scenario: Lift called on a slow connection
- **WHEN** a player with 200 ms latency watches another player call the lift
- **THEN** the player sees the warning and the cage start at the same time as everyone else, with no jump

### Requirement: Movement checks on mechanisms
The server's movement check SHALL allow for a mechanism's motion only while the server holds the
player as standing on it, and SHALL check the player's own movement relative to the mechanism.
Movement a mechanism did not provide SHALL be corrected.

#### Scenario: Riding the lift
- **WHEN** a mouse stands in the cage during a full trip
- **THEN** the server accepts every upload without a correction

#### Scenario: Faking a ride
- **WHEN** a client claims a 3 m rise while the server holds it as not in the cage
- **THEN** the server corrects the position

### Requirement: Riders move smoothly for others
Other players riding a mechanism SHALL appear to stay on it, without trailing or jumping, including
when they board and leave.

#### Scenario: Watching a rider
- **WHEN** the seeker watches a mouse ride the lift and step out
- **THEN** the mouse stays in the cage during the trip and steps out without a jump in position
