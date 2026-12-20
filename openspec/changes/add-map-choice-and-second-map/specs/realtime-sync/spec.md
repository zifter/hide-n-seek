# Spec Delta: realtime-sync

## ADDED Requirements

### Requirement: Mechanism state sync
The server SHALL send a mechanism's new state to every player when a trigger is accepted, with a
start time far enough ahead that every player receives it before the motion begins. Scheduled
mechanisms SHALL need no messages. The room view for joining or reconnecting players SHALL include
the state of every mechanism.

#### Scenario: Lift called on a slow connection
- **WHEN** a player with 200 ms latency watches another player call the lift
- **THEN** the player sees the warning and the motion start at the same time as everyone else, with no jump

### Requirement: Movement checks on mechanisms
The server's movement checks SHALL allow for the motion of the mechanism a player stands on, so a
rider is never corrected for being carried. Movement beyond the mechanism's motion and the normal
limits SHALL still be corrected.

#### Scenario: Riding the conveyor at full speed
- **WHEN** a mouse runs west along the conveyor at walking speed plus the belt speed
- **THEN** the server accepts the movement without a correction

#### Scenario: Faking a ride
- **WHEN** a client claims a vertical jump of 3 m while not standing on the lift
- **THEN** the server corrects the position

### Requirement: Riders move smoothly for others
Other players riding a mechanism SHALL appear to stay on it, moving with it without trailing or
jittering.

#### Scenario: Watching a rider on the turntable
- **WHEN** the seeker watches a mouse ride the turning bridge
- **THEN** the mouse stays on the bridge throughout the turn
