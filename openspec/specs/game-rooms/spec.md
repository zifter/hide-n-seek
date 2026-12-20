# game-rooms Specification

## Purpose

Lets a group of friends gather in a private game room identified by a short code or link,
with a host who controls when the game starts.

## Requirements

### Requirement: Create a room
The system SHALL let any visitor create a new room. A new room gets a unique code of 4
uppercase Latin letters, excluding the easily confused letters I and O. The creator receives a
one-use host ticket that reserves the host role for them.

#### Scenario: Visitor creates a room
- **WHEN** a visitor presses "Create room" on the start screen
- **THEN** the system creates a room with a 4-letter code not used by any active room
- **AND** the visitor gets a host ticket and is taken to that room's join form
- **AND** the lobby shows the code and a copyable link `https://nooks.zifter.dev/<CODE>`

#### Scenario: Generated code collides with an active room
- **WHEN** a generated code belongs to a room that still has players or unexpired state
- **THEN** the system generates another code instead of reusing it

### Requirement: Host ticket
The host role SHALL go to the player who joins with the room's valid host ticket, even if
someone else joins first. A ticket works once and expires 2 minutes after creation. If it
expires unused, the earliest-joined player becomes host.

#### Scenario: Friend opens the link before the creator joins
- **WHEN** a friend joins the new room before the creator, and then the creator joins with the ticket
- **THEN** the creator becomes host and the friend is a normal player

#### Scenario: Ticket reused
- **WHEN** a second connection presents an already used host ticket
- **THEN** the server joins it as a normal player, or rejects it if the room is full

#### Scenario: Room never joined
- **WHEN** nobody joins a new room within 2 minutes of its creation
- **THEN** the room is deleted and its code becomes available again

### Requirement: Join a room by code or link
The system SHALL let a visitor join an existing room by typing its code on the start screen
or by opening the room link. Codes are case-insensitive. Before showing the join form, the
client SHALL look up the room and get whether it exists, its player count, phase and the
colors already taken.

#### Scenario: Join by link
- **WHEN** a visitor opens `https://nooks.zifter.dev/abcd` and room `ABCD` exists
- **THEN** the visitor sees the join form for room `ABCD` with taken colors marked unavailable

#### Scenario: Unknown code
- **WHEN** a visitor enters a code for which no active room exists
- **THEN** the system shows a "room not found" message and stays on the start screen

### Requirement: Player identity in a room
Before entering a room, a player SHALL choose a display name of 1-16 characters (trimmed,
control characters removed) and a color from a fixed palette of at least 10 colors. Names and
colors are unique within a room; the server decides on conflicts at join time.

#### Scenario: Name already taken
- **WHEN** a player joins with a name already used in the room, compared case-insensitively
- **THEN** the system appends a number to make the name unique and shows the final name

#### Scenario: Color already taken
- **WHEN** a player picks a color that the lookup reported as taken
- **THEN** that color is shown as unavailable and the player cannot select it

#### Scenario: Color taken between lookup and join
- **WHEN** another player takes the chosen color after the lookup but before the join
- **THEN** the server rejects the join with a "color taken" error and the current taken colors
- **AND** the client asks the player to pick another color without losing the entered name

### Requirement: Room capacity
A room SHALL hold at most 10 players, counting humans and bots. Until the host ticket is used or
expires, one of the 10 places SHALL stay reserved for the creator. A round SHALL need at least 2
players, of which at least one is a connected human. With fewer than 4 players, the lobby SHALL
show a hint that 4 or more are recommended and offer to add bots.

#### Scenario: Room is full
- **WHEN** an 11th human tries to join a room with 10 humans
- **THEN** the system rejects the join with a "room is full" message

#### Scenario: Room fills before the creator joins
- **WHEN** 9 friends join a new room before the creator and a 10th friend tries to join
- **THEN** the 10th friend is rejected as "room is full" and the creator can still join with the ticket

#### Scenario: Host tries to start alone
- **WHEN** the host is the only connected player and there are no bots
- **THEN** the "Start" control is disabled with a hint that at least 2 players are needed, and the lobby offers to add bots

#### Scenario: Three players
- **WHEN** three players are connected in the lobby
- **THEN** the host can start, and the lobby shows that 4 or more players are recommended

### Requirement: Host controls
Only the host SHALL be able to start the game, start the next round, or return everyone to the
lobby. Requests from anyone else SHALL be ignored.

#### Scenario: Non-host cannot start
- **WHEN** a player who is not the host sends a start request
- **THEN** the server ignores the request and the room state does not change

### Requirement: Host succession
A host who disconnects SHALL stay host through the reconnect grace period. When the host is
removed, the earliest-joined connected player becomes host. If no player is connected, the room
has no host until a player connects, and the first player to connect becomes host.

#### Scenario: Host reloads the page
- **WHEN** the host disconnects and reconnects within the grace period
- **THEN** they are still host

#### Scenario: Host leaves
- **WHEN** the host's grace period expires
- **THEN** the earliest-joined connected player becomes host and all clients show the new host

#### Scenario: Everyone offline, then one returns
- **WHEN** all players are offline, the host's grace expires, and a non-host player reconnects within their own grace period
- **THEN** that player becomes host

### Requirement: Late joiners
A player who joins while a round is in progress SHALL wait as a restricted spectator until the
round ends. They take part as a normal player from the next round.

#### Scenario: Join mid-round
- **WHEN** a player joins during the hiding or seeking phase
- **THEN** the player becomes a restricted spectator and is not counted as a hider or seeker in that round
- **AND** the player is included in seeker rotation and scoring from the next round

### Requirement: Reconnect grace period
A disconnected player SHALL keep their slot for a 30-second grace period, keeping their name,
color, score, host status and round state. Rejoining in time restores all of it. When the grace
period expires, the player is removed from the room and the others are told.

#### Scenario: Page reload during a round
- **WHEN** a hider reloads the page and reconnects within 30 seconds
- **THEN** the player rejoins with the same identity, score and role
- **AND** the player keeps their caught or not-caught status for the current round

#### Scenario: Grace period expires
- **WHEN** a disconnected player does not return within 30 seconds
- **THEN** the system removes the player from the room and announces their departure to others

#### Scenario: Fresh join from a new tab
- **WHEN** someone opens the room link in a new tab that has no reconnect token for the room
- **THEN** they join as a new player, never as an existing one

#### Scenario: Takeover with the same token
- **WHEN** a player's reconnect token is used from a new connection while the old one is still open
- **THEN** the new connection takes over and the old connection is closed as "replaced" and ignored from then on

### Requirement: Room expiry
A room with no connected players SHALL be deleted 10 minutes after the last player disconnects,
and its code becomes available again. This deadline SHALL fire even if no request reaches the
room.

#### Scenario: Everyone leaves
- **WHEN** the last player disconnects and nobody joins for 10 minutes
- **THEN** the room state is deleted and its link shows "room not found"

### Requirement: Humans joining rooms with bots
A human who joins a room that is not full SHALL join under the normal rules and no bot SHALL leave.
A human who joins a room that is full only because of bots SHALL take the place of the newest
unreserved bot: at once in the lobby or on the results screen, or at the end of the current round
(as a restricted spectator until then, reserving that bot). A room SHALL hold at most 3 such
reservations; a reservation SHALL be released if the reserving human's grace expires first.

#### Scenario: Human replaces a bot in the lobby
- **WHEN** a room has 2 humans and 8 bots in the lobby and a third human joins
- **THEN** the newest bot leaves and the third human joins

#### Scenario: Human joins a full room mid-round
- **WHEN** a room has 1 human and 9 bots during seeking and a second human joins
- **THEN** the second human joins as a restricted spectator, and at the round end the newest bot leaves and the second human plays the next round

#### Scenario: Too many late joiners
- **WHEN** a room has 1 human and 9 bots during seeking, 3 humans have already joined as spectators with reservations, and a fifth human tries to join
- **THEN** the fifth human is rejected as "room is full"

#### Scenario: Reserving human leaves
- **WHEN** a human who reserved a bot mid-round leaves and the grace period expires before the round ends
- **THEN** the reservation is released and the bot stays in the next round

#### Scenario: Room with free places and bots
- **WHEN** a room has 1 human and 5 bots in the lobby and a second human joins
- **THEN** the second human joins and all 5 bots stay

### Requirement: Player colors with bots
Humans in a room SHALL always have distinct palette colors, and the colors offered as taken to a
joining human SHALL be only those held by humans. A bot SHALL take a color no one holds if one is
free, and otherwise MAY share a color with another bot. Bots SHALL always be distinguishable by the
bot badge, the name label and a bot marker on the character. When a human picks a color a bot
holds, the bot SHALL switch to another color.

#### Scenario: Thirteen records
- **WHEN** a room holds 10 active players (2 humans, 8 bots) and 3 spectators with reservations
- **THEN** all 5 humans have distinct colors, some bots share a color, and every bot shows its badge and marker

#### Scenario: Human takes a bot's color
- **WHEN** a joining human picks the color held by a bot
- **THEN** the join succeeds and the bot switches to another color

### Requirement: Host bot controls
In the lobby and on the results screen, the host SHALL be able to set the number of bots (within
capacity), the bot difficulty, and who seeks (take turns, always the host, never the host) with
an option to include bots in the seeker rotation. Requests from anyone else, or during a round,
SHALL be ignored. While reservations exist, the host SHALL not be able to add bots.

#### Scenario: Host adds bots
- **WHEN** the host of a 2-player lobby sets 4 bots on easy
- **THEN** four easy bots appear in the player list of every client

#### Scenario: Non-host tries to add bots
- **WHEN** a player who is not the host sends a bot setting request
- **THEN** the server ignores it and the room state does not change

### Requirement: Bot setting throttles
Bot setting requests SHALL be throttled to one per 2 s per room, and the bot roster SHALL change at
most 10 times per minute. Requests over the limit SHALL be rejected as rate limited without
changing the room.

#### Scenario: Bot setting spam
- **WHEN** the host sends 20 bot setting requests in one second
- **THEN** at most one is applied and the others are rejected as rate limited
