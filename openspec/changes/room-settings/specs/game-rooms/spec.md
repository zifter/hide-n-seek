## MODIFIED Requirements

### Requirement: Host controls
Only the host SHALL be able to start the game from the lobby or return everyone to the
lobby. Requests from anyone else SHALL be ignored. After a round nobody SHALL be able to start the next one for the others.

#### Scenario: Non-host cannot start
- **WHEN** a player who is not the host sends a start request
- **THEN** the server ignores the request and the room state does not change

#### Scenario: The host during the results
- **WHEN** the host sends a start request during the results
- **THEN** the server ignores it: the host presses "Next" like everybody else

### Requirement: Bot setting throttles
Changes of the number of bots SHALL be throttled to one per 2 s per room, and the bot roster SHALL change at
most 10 times per minute. All settings together SHALL change at most 10 times in 10 s. Requests over a limit SHALL be rejected as
rate limited without changing the room.

#### Scenario: Bot setting spam
- **WHEN** the host sends 20 changes of the number of bots in one second
- **THEN** at most one is applied and the others are rejected as rate limited

#### Scenario: Several settings in a row
- **WHEN** the host adds a bot and then changes the level and two rules within 2 s
- **THEN** all four changes are applied
