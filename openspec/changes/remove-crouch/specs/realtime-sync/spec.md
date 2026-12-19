# Spec Delta

## MODIFIED Requirements

### Requirement: Movement state upload
While a round is in progress, each client SHALL send its own position, facing, and posture
(standing or airborne) to the server at most 10 times per second, and only when the state has
changed or the server asks for a resync. The server SHALL read the posture value that older
clients sent for crouching as standing.

#### Scenario: Player stands still
- **WHEN** a player does not move or turn and the server has not asked for a resync
- **THEN** the client sends no movement messages

#### Scenario: Player moves
- **WHEN** a player moves continuously
- **THEN** the client sends movement messages no more often than 10 per second

#### Scenario: Stale client after the update
- **WHEN** a client loaded before crouching was removed sends a movement message with the old crouching posture
- **THEN** the server accepts the move and treats the player as standing
