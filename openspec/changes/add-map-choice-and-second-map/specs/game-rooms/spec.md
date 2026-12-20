# Spec Delta: game-rooms

## ADDED Requirements

### Requirement: The room remembers its next map
A room SHALL store the map chosen for its next round (a map or «Random») together with the map
of the current round. Both SHALL survive a reconnect, a host change and a room restore.
A room stored without a next map SHALL play the default map.

#### Scenario: Host changes after the choice
- **WHEN** the host picks the halt and then leaves, and another player becomes host
- **THEN** the next round still plays the halt, and the new host can change it

#### Scenario: Room restored between rounds
- **WHEN** a room is restored from storage between rounds after the host chose «Random»
- **THEN** «Random» is still the next map
