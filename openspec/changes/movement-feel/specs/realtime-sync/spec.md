## MODIFIED Requirements

### Requirement: Movement state upload
While a round is in progress, each client SHALL send its own position, facing, and posture
(standing or airborne) to the server at most 10 times per second, and only when the state has
changed or the server asks for a resync. A landing SHALL be sent at once besides, so that the server
knows of the ground before the next jump.

#### Scenario: Player stands still
- **WHEN** a player does not move or turn and the server has not asked for a resync
- **THEN** the client sends no movement messages

#### Scenario: Player moves
- **WHEN** a player moves continuously
- **THEN** the client sends movement messages no more often than 10 per second

#### Scenario: Landing between two uploads
- **WHEN** a player lands 30 ms after an upload and jumps again at once
- **THEN** the landing is sent before the new jump and the server sends no correction
