# Spec Delta

## Purpose

Lets a group of friends gather in a private game room identified by a short code or link,
with a host who controls when the game starts.

## ADDED Requirements

### Requirement: Create a room
The system SHALL let any visitor create a new room. A new room gets a unique code of 4
uppercase Latin letters, excluding the easily confused letters I and O, and the creator
becomes the room host.

#### Scenario: Visitor creates a room
- **WHEN** a visitor presses "Create room" on the start screen
- **THEN** the system creates a room with a 4-letter code not used by any active room
- **AND** the visitor enters that room's lobby as host
- **AND** the lobby shows the code and a copyable link `https://game.zifter.dev/<CODE>`

#### Scenario: Generated code collides with an active room
- **WHEN** a generated code belongs to a room that still has players or unexpired state
- **THEN** the system generates another code instead of reusing it

### Requirement: Join a room by code or link
The system SHALL let a visitor join an existing room by typing its code on the start screen
or by opening the room link. Codes are case-insensitive.

#### Scenario: Join by link
- **WHEN** a visitor opens `https://game.zifter.dev/abcd` and room `ABCD` exists
- **THEN** the visitor sees the join form for room `ABCD`

#### Scenario: Unknown code
- **WHEN** a visitor enters a code for which no active room exists
- **THEN** the system shows a "room not found" message and stays on the start screen

### Requirement: Player identity in a room
Before entering a room, a player SHALL choose a display name of 1-16 characters (trimmed,
control characters removed) and a color from a fixed palette of at least 10 colors. Names and
colors are unique within a room.

#### Scenario: Name already taken
- **WHEN** a player joins with a name already used in the room, compared case-insensitively
- **THEN** the system appends a number to make the name unique and shows the final name

#### Scenario: Color already taken
- **WHEN** a player picks a color that another player in the room already has
- **THEN** that color is shown as unavailable and the player cannot select it

### Requirement: Room capacity
A room SHALL hold at most 10 players. A game round SHALL require at least 2 connected
players.

#### Scenario: Room is full
- **WHEN** an 11th player tries to join
- **THEN** the system rejects the join with a "room is full" message

#### Scenario: Host tries to start alone
- **WHEN** the host is the only connected player
- **THEN** the "Start" control is disabled with a hint that at least 2 players are needed

### Requirement: Host controls
The host SHALL be the only player who can start the game and start the next round from the
results screen. If the host disconnects for longer than the reconnect window, the player who
joined earliest among those still connected becomes host.

#### Scenario: Non-host cannot start
- **WHEN** a player who is not the host sends a start request
- **THEN** the server ignores the request and the room state does not change

#### Scenario: Host leaves
- **WHEN** the host's connection is gone longer than the reconnect window
- **THEN** the earliest-joined connected player becomes host and all clients show the new host

### Requirement: Late joiners
A player who joins while a round is in progress SHALL enter as a ghost spectator for the rest
of that round and take part as a normal player from the next round.

#### Scenario: Join mid-round
- **WHEN** a player joins during the hiding or seeking phase
- **THEN** the player spawns as a ghost and is not counted as a hider or seeker in that round
- **AND** the player is included in seeker rotation and scoring from the next round

### Requirement: Reconnect keeps the slot
The system SHALL let a disconnected player return to the same room within 30 seconds and keep
their name, color, score, host status and round role.

#### Scenario: Page reload during a round
- **WHEN** a hider reloads the page and reconnects within 30 seconds
- **THEN** the player rejoins with the same identity, score and role
- **AND** the player keeps their caught or not-caught status for the current round

#### Scenario: Reconnect window expires
- **WHEN** a disconnected player does not return within 30 seconds
- **THEN** the system removes the player from the room and announces their departure to others

### Requirement: Room expiry
A room with no connected players SHALL be deleted after 10 minutes, and its code becomes
available again.

#### Scenario: Everyone leaves
- **WHEN** the last player disconnects and nobody joins for 10 minutes
- **THEN** the room state is deleted and its link shows "room not found"
