## ADDED Requirements

### Requirement: Guidance in the first rounds
In the first three rounds played on a device, the line under the timer SHALL say what to do in the
current phase and role instead of only naming the phase. Later rounds SHALL show the phase name.

#### Scenario: A new mouse
- **WHEN** a player's first round starts and they are a mouse
- **THEN** the line under the timer tells them where a mouse can hide, and once seeking starts to sit still when the cat is near

## MODIFIED Requirements

### Requirement: Role reveal
At the start of every round each player SHALL see who they are (cat or mouse) with the role emblem, a
one-line goal and the main controls for their current input device. The reveal SHALL last at most
1.6 seconds, SHALL be dismissable by any key, click or tap, and SHALL NOT block movement. In the first
three rounds played on a device it SHALL last up to 5 seconds and SHALL be dismissable after 1.6 seconds.

#### Scenario: Mouse on a phone
- **WHEN** a round starts and a phone player is a mouse
- **THEN** a plate "You’re a mouse" shows the goal and the touch icons for the mask, cheese and jump, and the player can already move

#### Scenario: Dismiss early
- **WHEN** a desktop player presses any key while the reveal shows, after the first three rounds
- **THEN** the reveal closes at once and the key press is not lost for movement

#### Scenario: First solo round
- **WHEN** a new player starts their first solo round and presses a movement key at once
- **THEN** the player moves and the reveal stays long enough to be read

### Requirement: Pause
Pause SHALL say that the round keeps running and show the live time, and offer resume, settings,
the goal and controls of the current role, and leaving the room with a confirmation. On a role or phase
change all held input SHALL be cleared; pause SHALL stay open through hiding to seeking and caught
to ghost, on the page that was open, with the controls of the new role, and SHALL close when the round ends.

#### Scenario: Leave from pause
- **WHEN** a player chooses to leave the room in pause
- **THEN** the game asks for confirmation and the round keeps running while it asks

#### Scenario: Phase change while paused
- **WHEN** a mouse holds forward, opens pause, and seeking starts and the mouse is caught before resuming
- **THEN** after resume the ghost does not move until a key is pressed again, and pause showed the ghost controls

### Requirement: Restricted spectator interface
A late joiner during a round SHALL see only what the restricted view carries: the timer, the
seeker, the delivery count and the scoreboard, with a note that they play from the next round. No
hider data, no role reveal, no notice of catches and no feed lines about carriers SHALL appear.

#### Scenario: Late joiner
- **WHEN** a player joins during seeking
- **THEN** they see the timer, the scoreboard and "you play from the next round", and no mice-left heads with colors
