# Spec Delta: realtime-sync

## ADDED Requirements

### Requirement: Movement checks credit belts only for riders
The server's movement check SHALL allow for a belt's motion only for an upload interval that starts
and ends with the player's feet on the belt, SHALL never credit a player who was not on it at both
ends, and SHALL keep the credit lost when boarding or leaving within the movement tolerance at the
normal upload rate. A player on the belt whose uploads stop SHALL be carried by the server to the
belt's end.

#### Scenario: Riding the belt at full speed
- **WHEN** a mouse runs west along the belt at walking speed plus the belt speed
- **THEN** the server accepts the movement without a correction

#### Scenario: Belt speed off the belt
- **WHEN** a client moves at walking speed plus the belt speed on the platform
- **THEN** the server corrects the position

#### Scenario: Stepping onto the belt mid-interval
- **WHEN** a mouse steps onto the belt halfway through an upload interval at the normal upload rate
- **THEN** that interval gets no belt credit, the difference stays within the movement tolerance, and there is no correction

#### Scenario: A rider whose uploads stop
- **WHEN** a mouse on the belt stops sending positions
- **THEN** every player sees the mouse carried to the belt's end, and the mouse gets that position when it resumes
