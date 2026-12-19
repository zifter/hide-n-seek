# Spec Delta

## Purpose

Keeps every player's view of the room consistent in real time over one WebSocket connection
per player, with the room server as the source of truth for game state.

## ADDED Requirements

### Requirement: One session connection per player
Each player in a room SHALL hold one WebSocket connection to that room. All lobby, round and
movement messages for the room SHALL go over that connection as versioned JSON messages.

#### Scenario: Client connects
- **WHEN** a player submits the join form
- **THEN** the client opens a WebSocket to the room endpoint and sends a join message
- **AND** the server replies with the player's id, a reconnect token and the full room state

#### Scenario: Protocol version mismatch
- **WHEN** a client sends a protocol version the server does not support
- **THEN** the server closes the connection with a reason that asks the player to reload the page

### Requirement: Movement state upload
While a round is in progress, each client SHALL send its own position, facing, and posture
(standing, crouching, airborne) to the server at most 10 times per second, and only when the
state has changed.

#### Scenario: Player stands still
- **WHEN** a player does not move or turn
- **THEN** the client sends no movement messages

#### Scenario: Player moves
- **WHEN** a player moves continuously
- **THEN** the client sends movement messages no more often than 10 per second

### Requirement: Server snapshots
During the hiding and seeking phases, the server SHALL broadcast a snapshot of player states at
10 snapshots per second. Each snapshot carries a server timestamp. In the lobby and results
screen, the server SHALL send state only when it changes.

#### Scenario: Round in progress
- **WHEN** a round is in the hiding or seeking phase
- **THEN** every connected client receives about 10 snapshots per second

#### Scenario: Lobby idle
- **WHEN** the room is in the lobby and nothing changes
- **THEN** the server sends no messages

### Requirement: Smooth remote movement
Clients SHALL render remote players by interpolating between received snapshots with a fixed
render delay of about 100 ms, so remote movement looks continuous at 10 snapshots per second.

#### Scenario: Remote player walks across the room
- **WHEN** a remote player moves at constant speed
- **THEN** their avatar moves smoothly without visible jumps between snapshots

#### Scenario: Snapshot lost or late
- **WHEN** a snapshot does not arrive in time
- **THEN** the client keeps the remote avatar at its last known state for up to 250 ms instead of predicting far ahead

### Requirement: Server sanity checks on movement
The server SHALL reject movement updates that move a player faster than the maximum movement
speed plus a tolerance, or outside the map bounds, and SHALL send the player a correction to
their last accepted position.

#### Scenario: Teleport attempt
- **WHEN** a client reports a position 20 m away from its last accepted position 100 ms earlier
- **THEN** the server keeps the last accepted position and sends a correction to that client

#### Scenario: Seeker moves during hiding phase
- **WHEN** the seeker reports a new position during the hiding phase
- **THEN** the server keeps the seeker at the seeker spawn point and sends a correction

### Requirement: Role-based visibility of state
The server SHALL NOT send the seeker any hider positions during the hiding phase, and SHALL
NOT send ghost positions to the seeker or to hiders who are still in play.

#### Scenario: Seeker during hiding phase
- **WHEN** the hiding phase is running
- **THEN** snapshots sent to the seeker contain no hider states

#### Scenario: Ghosts are hidden from the living
- **WHEN** there are ghosts in the room during a round
- **THEN** snapshots sent to the seeker and to hiders still in play contain no ghost states

### Requirement: Connection status feedback
The client SHALL show a visible "reconnecting" indicator when the connection drops and SHALL
try to reconnect automatically with backoff for up to 30 seconds.

#### Scenario: Network blip
- **WHEN** the WebSocket closes unexpectedly
- **THEN** the client shows "reconnecting" and retries using the stored reconnect token
- **AND** the client hides the indicator after the server confirms the rejoin
