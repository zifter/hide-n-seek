# realtime-sync Specification

## Purpose

Keeps every player's view of the room consistent in real time over one WebSocket connection
per player, with the room server as the source of truth for game state.

## Requirements

### Requirement: One session connection per player
Each player in a room SHALL hold one WebSocket connection to that room. All lobby, round and
movement messages for the room SHALL go over that connection as versioned JSON messages.

#### Scenario: Client connects
- **WHEN** a player submits the join form
- **THEN** the client opens a WebSocket to the room endpoint and sends a join message
- **AND** the server replies with the player's id, a reconnect token and the room state that this player is allowed to see

#### Scenario: Protocol version mismatch
- **WHEN** a client sends a protocol version the server does not support
- **THEN** the server closes the connection with a reason that asks the player to reload the page

### Requirement: Stale connections are fenced
The server SHALL accept messages only from a player's current connection. When a player
rejoins, the server SHALL close the previous connection and ignore any message or close event
that still arrives from it, including after the room wakes from hibernation.

#### Scenario: Old tab sends a move
- **WHEN** a player rejoined from a new tab and the old tab sends a movement message
- **THEN** the server ignores the message and the player's position does not change

#### Scenario: Old connection closes late
- **WHEN** the replaced connection's close event arrives after the new connection is active
- **THEN** the player stays connected and no grace period starts

### Requirement: Replaced connections do not fight back
A client whose connection the server closed as "replaced" SHALL NOT reconnect automatically. It
SHALL show that the game is open elsewhere and offer "Play here", which takes the slot back
with the reconnect token. A join without a token is always a fresh join as a new player.

#### Scenario: Two tabs with the same token
- **WHEN** a duplicated tab takes over a player's slot and the original tab is closed as "replaced"
- **THEN** the original tab stops retrying and shows "Open in another tab" with a "Play here" button
- **AND** the two tabs do not take the slot from each other in a loop

#### Scenario: Play here
- **WHEN** the player presses "Play here" in the replaced tab
- **THEN** that tab takes over the slot and the other tab is closed as "replaced"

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

### Requirement: Position resync
After the room server wakes from hibernation during a round, and after every rejoin, the server
SHALL ask the client for a resync. A rejoining client SHALL first place its avatar at the
server's last accepted position for it. The client then sends its full movement state at once,
even if it is standing still.

#### Scenario: Room wakes while a hider stands still
- **WHEN** the room wakes during the seeking phase and a hider has not moved for a minute
- **THEN** the server asks for a resync and the hider's client sends its current position immediately

#### Scenario: Page reload mid-round
- **WHEN** a hider reloads the page during the seeking phase and rejoins
- **THEN** the client places the hider at the server's last accepted position, not at a spawn point
- **AND** its resync reply passes the movement check, and the hider is not teleported or corrected

### Requirement: Cold restart recovery
The server SHALL save each player's last accepted position on disconnect and in a checkpoint
every 5 seconds during a round. After a restart, every session without a live connection (round
players, lobby players, hosts, spectators) goes into grace at its saved position. If nobody is
connected, the empty-room expiry starts.

#### Scenario: Restart with no connections left
- **WHEN** the room server restarts mid-round with no open connections and no in-memory state
- **THEN** every player of the round is in their grace period at the newest saved position, normally no older than 5 seconds
- **AND** hiders who do not return stay catchable there until their grace period ends

#### Scenario: Restart in the lobby
- **WHEN** the room server restarts while the room is in the lobby and nobody reconnects
- **THEN** every player, including the host, goes into grace, and is removed when it expires
- **AND** the room is deleted 10 minutes after that unless someone joins

#### Scenario: Saved positions missing or stale
- **WHEN** the room server restarts mid-round and the newest position checkpoint is missing or older than 15 seconds (three missed checkpoints)
- **THEN** the round is aborted with no winner and no points, and players who return see the results screen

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

#### Scenario: Room wakes during a round
- **WHEN** the room wakes from hibernation during a round
- **THEN** exactly one snapshot stream runs, so clients do not receive duplicate snapshots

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
The server SHALL reject movement updates that move a player farther than the maximum speed
allows for the elapsed time, plus a tolerance, or outside the map bounds. Elapsed time counts
for at most 0.5 seconds. On rejection, the server sends a correction to the last accepted position.

#### Scenario: Teleport attempt
- **WHEN** a client reports a position 20 m away from its last accepted position 100 ms earlier
- **THEN** the server keeps the last accepted position and sends a correction to that client

#### Scenario: Teleport after standing still
- **WHEN** a client stands still for 60 seconds and then reports a position 20 m away
- **THEN** the server allows only 0.5 seconds of movement, rejects the update and sends a correction

#### Scenario: Seeker moves during hiding phase
- **WHEN** the seeker reports a new position during the hiding phase
- **THEN** the server keeps the seeker at the seeker spawn point and sends a correction

### Requirement: Role-based visibility of state
Every message that carries player states (welcome, rejoin, room state and snapshots) SHALL be
filtered per recipient. Hiders see the seeker and each other. The seeker gets no hider states in
the hiding phase. The seeker and hiders in play get no ghost or spectator states.

#### Scenario: Seeker during hiding phase
- **WHEN** the hiding phase is running
- **THEN** snapshots sent to the seeker contain no hider states

#### Scenario: Seeker reconnects during hiding phase
- **WHEN** the seeker rejoins during the hiding phase
- **THEN** the rejoin payload contains no hider states

#### Scenario: Hiders see each other
- **WHEN** two hiders are in play
- **THEN** each one's snapshots contain the other hider's state

#### Scenario: Ghosts are hidden from the living
- **WHEN** there are ghosts in the room during a round
- **THEN** snapshots sent to the seeker and to hiders still in play contain no ghost states

### Requirement: Item and cheese visibility
Cheese at its spots and the delivery count SHALL go to everyone. Carriers, crumb trails and
dropped pieces SHALL go only to players who may see hiders, never to restricted spectators. With
the room economy, traps and poppers in flight go to everyone, and reveals and trap markers only
to the seeker.

#### Scenario: Spectator and a carrier
- **WHEN** a hider carries cheese while a restricted spectator watches
- **THEN** the spectator receives no carrier, no crumbs and no dropped-piece position

#### Scenario: Popper reveal
- **WHEN** a popper reveals two hiders
- **THEN** only the seeker receives the reveal, and the hiders' own messages do not say they were revealed

### Requirement: Restricted spectator view
Late joiners SHALL receive only the map, the seeker's state, the timer and the scoreboard until
the round ends. They SHALL NOT receive any hider or ghost states.

#### Scenario: Second-tab scouting
- **WHEN** a hider opens the room in a second tab during the seeking phase
- **THEN** the second tab joins as a restricted spectator and its messages contain no hider positions

### Requirement: Connection status feedback
The client SHALL show a visible "reconnecting" indicator when the connection drops and SHALL
try to reconnect automatically with backoff for up to 30 seconds.

#### Scenario: Network blip
- **WHEN** the WebSocket closes unexpectedly
- **THEN** the client shows "reconnecting" and retries using the stored reconnect token
- **AND** the client hides the indicator after the server confirms the rejoin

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
