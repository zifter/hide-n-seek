## MODIFIED Requirements

### Requirement: Reconnect grace period
A player whose connection is lost, who reloads the page or who closes the tab SHALL keep their slot for a 30-second grace
period, keeping their name, color, score, host status and round state. Rejoining in time restores all of it. When the grace
period expires, the player is removed from the room and the others are told. A player who confirms "Leave room" SHALL have no
grace period: everything that happens when it expires SHALL happen at once.

#### Scenario: Page reload during a round
- **WHEN** a hider reloads the page and reconnects within 30 seconds
- **THEN** the player rejoins with the same identity, score and role
- **AND** the player keeps their caught or not-caught status for the current round

#### Scenario: Grace period expires
- **WHEN** a disconnected player does not return within 30 seconds
- **THEN** the system removes the player from the room and announces their departure to others

#### Scenario: Leaving on purpose
- **WHEN** a player confirms "Leave room"
- **THEN** the player is out of the room at once and the others are told
- **AND** a host who leaves hands the room over at once

#### Scenario: Fresh join from a new tab
- **WHEN** someone opens the room link in a new tab that has no reconnect token for the room
- **THEN** they join as a new player, never as an existing one

#### Scenario: Takeover with the same token
- **WHEN** a player's reconnect token is used from a new connection while the old one is still open
- **THEN** the new connection takes over and the old connection is closed as "replaced" and ignored from then on

## ADDED Requirements

### Requirement: A colour nobody picked
A join SHALL say when the player did not pick the color. If such a color is taken, the server SHALL give the player a free one
and let them in. A color the player picked SHALL never be changed without asking.

#### Scenario: Friends join at the same moment
- **WHEN** three friends who touched no color join with the same one
- **THEN** all three are in the room with three colors

#### Scenario: Picked color
- **WHEN** a player picked a color that another player took a moment earlier
- **THEN** the join is refused and the player is asked again

### Requirement: Bots with different names
Bots in one room SHALL have different names, also after bots left and others came.

#### Scenario: Bots come and go
- **WHEN** the number of bots goes from 9 to 3 and back to 9
- **THEN** nine different names are in the list
