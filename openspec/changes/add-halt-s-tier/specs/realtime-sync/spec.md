# Spec Delta: realtime-sync

## ADDED Requirements

### Requirement: Movement checks credit belts only for riders
The server's movement check SHALL allow for a belt's motion only for the part of an upload
interval during which the player's feet were on the belt, and SHALL correct belt-speed movement by
a player who was not on it.

#### Scenario: Riding the belt at full speed
- **WHEN** a mouse runs west along the belt at walking speed plus the belt speed
- **THEN** the server accepts the movement without a correction

#### Scenario: Belt speed off the belt
- **WHEN** a client moves at walking speed plus the belt speed on the platform
- **THEN** the server corrects the position

#### Scenario: Stepping onto the belt mid-interval
- **WHEN** a mouse steps onto the belt halfway through an upload interval
- **THEN** the server credits the belt only for the second half of the interval
