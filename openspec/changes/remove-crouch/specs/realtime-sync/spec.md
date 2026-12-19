# Spec Delta

## MODIFIED Requirements

### Requirement: Movement state upload
While a round is in progress, each client SHALL send its own position, facing, and posture
(standing or airborne) to the server at most 10 times per second, and only when the state has
changed or the server asks for a resync.

#### Scenario: Player stands still
- **WHEN** a player does not move or turn and the server has not asked for a resync
- **THEN** the client sends no movement messages

#### Scenario: Player moves
- **WHEN** a player moves continuously
- **THEN** the client sends movement messages no more often than 10 per second

## ADDED Requirements

### Requirement: Old clients after a physics change
A client of an older protocol version SHALL be closed with a reload request on its next message,
including on a socket that is already open, and none of its movement SHALL be applied. The
protocol version SHALL change whenever the shared movement physics changes.

#### Scenario: Stale client after the update
- **WHEN** a client loaded before crouching was removed sends movement messages on its open socket, walking crouched under a table
- **THEN** the server closes the socket with a reload request on the first message and applies none of the moves

### Requirement: Restored positions fit the body
Positions restored from state written by an older version SHALL be standing or airborne and SHALL
fit the player's body; a seeker or hider body that does not fit SHALL be moved to the nearest place
where it does.

#### Scenario: Restore of a crouched pose
- **WHEN** the room restores a checkpoint in which the seeker was crouched under a table the standing seeker does not fit under
- **THEN** the seeker is standing at the nearest place next to the table where the body fits, and no snapshot carries the old crouching posture
