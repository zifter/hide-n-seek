## MODIFIED Requirements

### Requirement: Join form with name and color
The join form SHALL show the room code, the number of players, a name field, the 12 player colors
as swatches and a contestant card preview in the chosen color. It SHALL lock exactly the colors
the room lookup reports as taken and SHALL need no bot or owner data. When a round is running the
form SHALL say that the player will watch until the next round. A player without a color from before SHALL be offered a
random free one.

#### Scenario: Color taken meanwhile
- **WHEN** a player submits a color they picked and that another player took a moment earlier
- **THEN** the form stays open, marks that color as taken, selects a free one and says so
- **AND** the message is in sight on every screen size

#### Scenario: Small phone
- **WHEN** the join form opens on a 360-pixel-wide phone
- **THEN** all 12 swatches fit without horizontal scrolling and each is at least 48 pixels wide

## ADDED Requirements

### Requirement: The lobby without scrolling
The room code, all players and the start button or the waiting line SHALL be in sight without scrolling at 1100x650, 800x500,
760x350 and 390x844. A player who comes or goes SHALL move no control.

#### Scenario: Small window
- **WHEN** a host with nine others opens the lobby on a phone of 760x350
- **THEN** the code, ten names and "Start round" are in sight, and only the settings scroll

### Requirement: Every press on the number of bots counts
The number of bots SHALL follow every press at once, each press counting from the number shown at that moment, also while the
server takes no change yet, and the client SHALL send the last number when it does. The controls SHALL not be drawn again
between a press and its release.

#### Scenario: Five quick presses
- **WHEN** the host presses "+" five times within a second
- **THEN** the number says 5 at once and five bots are in the room within 3 s

#### Scenario: Presses that follow each other closely
- **WHEN** the host holds "+" for 100 ms five times with 50 ms between
- **THEN** the number goes from 1 to 5 with the presses and the room has five bots

### Requirement: The round gets the bots that are shown
A start SHALL wait until the room has the number of bots that is shown, and SHALL never wait without an end. If the room does
not take the number, or does not answer, the number SHALL go back to what the room has, the start SHALL be off and a line
beside it SHALL say why.

#### Scenario: Back to the number the room has
- **WHEN** the room has one bot and the host presses "+", "−" and "Start round" within a second
- **THEN** the round begins with one bot

#### Scenario: Ten changes within a minute
- **WHEN** the room has taken ten changes in a minute and the host presses "+" and "Start round"
- **THEN** within 5 s the number goes back and "Start round" can be pressed again

### Requirement: A room code can be corrected
After a code that opens no room, typing or pasting SHALL replace it, and a press on one box SHALL replace that letter.

#### Scenario: Typed again
- **WHEN** the message says that no room has the code and the player types four letters
- **THEN** the boxes hold the new code
