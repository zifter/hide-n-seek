## ADDED Requirements

### Requirement: The pause after a round
The next round SHALL start as soon as every connected person is ready, and by itself when the pause is over. Bots and people who are
not connected SHALL not count. The pause SHALL last as long as the host chose; with "auto" 6 s for one person alone and 15 s for two
or more. While too few are there for a round there SHALL be no timer; it SHALL start when a round becomes possible. A pause that is
running SHALL never get shorter.

#### Scenario: Everybody is ready
- **WHEN** the last of three connected people presses "Next"
- **THEN** the next round starts at once

#### Scenario: The only one who was not ready leaves
- **WHEN** two of three people are ready and the third one loses the connection
- **THEN** the next round starts at once

#### Scenario: Somebody joins during the results
- **WHEN** a friend joins 4 s after the round of a person alone with bots
- **THEN** the pause lasts 15 s from the end of the round, and the friend has to be ready too

#### Scenario: Somebody comes to a person who reads
- **WHEN** a person alone with bots has kept the pause going by reading, and a friend joins or comes back 20 s after the round
- **THEN** the pause goes on to its 30 s as before, and the friend has to be ready too

#### Scenario: The first one back is ready
- **WHEN** everybody has lost the connection and the first one back had pressed "Next"
- **THEN** the next round starts at once

#### Scenario: Back after a short drop
- **WHEN** somebody who was ready loses the connection and comes back
- **THEN** they are still ready

#### Scenario: Reading
- **WHEN** somebody opens the hiding places, the shop or the settings
- **THEN** this does not make them ready

## MODIFIED Requirements

### Requirement: Results screen
After each round, all players SHALL see a results screen with the winner side (or "no winner",
or "cheese victory"), each player's round points, cheese deliveries, the leaderboard, who was
caught, forfeited, and when, and, with the room economy, wallets and the shop. Everybody SHALL have a button that says they are
ready for the next round. The host can return everyone to the lobby.

#### Scenario: Round ends
- **WHEN** a round ends for any reason
- **THEN** every client shows the results screen with the same data and the "Next" button
- **AND** only the host sees the "Back to lobby" button

#### Scenario: Host starts next round
- **WHEN** the host has pressed "Next" and so has everybody else
- **THEN** a new round begins with the next seeker in rotation and scores carried over
