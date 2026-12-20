# Spec Delta: game-rooms

## ADDED Requirements

### Requirement: The room remembers its next map
A room SHALL store the map chosen for its next round (a map or «Random»), the map of the current
and the last round, each map's count of large rounds, and the state of its map draw, which advances
only when a round starts. They SHALL survive a reconnect, a host
change and a room restore. A room stored without a next map SHALL play the default map.

#### Scenario: Host changes after the choice
- **WHEN** the host picks another map and then leaves, and another player becomes host
- **THEN** the next round still plays that map, and the new host can change it

#### Scenario: Room restored between rounds
- **WHEN** a room is restored from storage between rounds after the host chose «Random»
- **THEN** «Random» is still the next map
