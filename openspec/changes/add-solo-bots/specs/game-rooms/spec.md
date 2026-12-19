# Spec Delta

## MODIFIED Requirements

### Requirement: Room capacity
A room SHALL hold at most 10 players, counting humans and bots. Until the host ticket is used or
expires, one of the 10 places SHALL stay reserved for the creator. A round SHALL need at least 2
players, of which at least one is a connected human. With fewer than 4 players, the lobby SHALL
show a hint that 4 or more are recommended and offer to add bots. A human who joins a room that is
not full SHALL join under the normal rules and no bot SHALL leave. A human who joins a room that is
full only because of bots SHALL take the place of the newest unreserved bot: at once in the lobby
or on the results screen, or at the end of the current round, joining as a restricted spectator
until then and reserving that bot. A room SHALL hold at most 3 such reservations at a time; a join
that would need another one SHALL be rejected as "room is full". A reservation SHALL be released if
the reserving human's grace expires before the round ends.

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

## ADDED Requirements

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
