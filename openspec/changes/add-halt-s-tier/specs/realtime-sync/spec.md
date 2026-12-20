# Spec Delta: realtime-sync

## ADDED Requirements

### Requirement: Movement checks credit belts only for riders
The server's movement check SHALL allow for a belt's motion for a player it saw on the belt, and
for a jump or fall from it until landing, SHALL never credit a player it did not see on the belt,
and SHALL keep any difference at boarding and landing within the movement tolerance at the normal
upload rate. A player on the belt whose uploads stop SHALL be carried by the server to the belt's
end, and SHALL not be credited twice for that time.

#### Scenario: Jumping along the belt
- **WHEN** a mouse runs west along the belt at full speed, jumps, lands on the belt and jumps again
- **THEN** the server accepts every upload without a correction

#### Scenario: Riding the belt at full speed
- **WHEN** a mouse runs west along the belt at walking speed plus the belt speed
- **THEN** the server accepts the movement without a correction

#### Scenario: Belt speed off the belt
- **WHEN** a client moves at walking speed plus the belt speed on the platform
- **THEN** the server corrects the position

#### Scenario: Stepping onto the belt mid-interval
- **WHEN** a mouse steps onto the belt halfway through an upload interval at the normal upload rate
- **THEN** the difference stays within the movement tolerance and there is no correction

#### Scenario: Boarding and jumping before the next upload
- **WHEN** a mouse runs from the floor onto the belt and jumps before its next regular upload
- **THEN** the server accepts every upload without a correction, because the client uploads the moment it boards

#### Scenario: A stale upload after the server carried a rider
- **WHEN** the server has carried a silent rider along the belt and an upload sent before that arrives
- **THEN** the server ignores it and keeps the advanced position until the client's answer to the correction

#### Scenario: A rider whose uploads stop
- **WHEN** a mouse on the belt stops sending positions
- **THEN** every player sees the mouse carried to the belt's end, and the mouse gets that position when it resumes
