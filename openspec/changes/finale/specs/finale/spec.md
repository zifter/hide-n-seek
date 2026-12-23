## ADDED Requirements

### Requirement: Rounds end with a finale
The last 30 s of seeking SHALL be the finale, or the last 20 s when seeking lasts less than 120 s. The room server SHALL tell every
player when it begins.

#### Scenario: A round of 150 s
- **WHEN** 120 s of seeking have passed
- **THEN** the finale begins, for everybody at the same moment

#### Scenario: A short round
- **WHEN** seeking lasts 100 s
- **THEN** the finale begins 20 s before its end

#### Scenario: The round ends sooner
- **WHEN** the last mouse is caught before the finale
- **THEN** there is no finale

### Requirement: The cat is faster in the finale
In the finale the seeker SHALL run about 15% faster. The server SHALL accept that speed only then and only from the seeker.

#### Scenario: Too early
- **WHEN** the seeker's client moves at the speed of the finale before it has begun
- **THEN** the server puts the seeker back

### Requirement: Cheese pays double coins in the finale
A piece delivered in the finale SHALL give every hider in play twice the coins it would give before. The points of the round and
the score SHALL stay the same.

#### Scenario: Cheese at the last moment
- **WHEN** a hider delivers a piece in the finale and stays free
- **THEN** it gets 3 points and 6 coins for it, and every other hider in play 1 point and 2 coins

### Requirement: Everybody knows that the finale is on
When the finale begins, every player in the round SHALL see a short notice with its length and hear a sound. While it lasts, the
timer SHALL stand out, a line SHALL say what is different, and music SHALL play that gets faster. The music SHALL follow the sound
setting, contain nothing that sounds like a step, and stop with the round.

#### Scenario: The finale begins
- **WHEN** 30 s of a long round are left
- **THEN** cat, mice and ghosts read that the last 30 s have begun, and the timer changes its colour

#### Scenario: Back in the middle
- **WHEN** a player reconnects 10 s after the finale has begun
- **THEN** the timer and the line show it, and there is no notice

#### Scenario: The connection is lost in the finale
- **WHEN** a player loses the connection in the finale and the round ends meanwhile
- **THEN** the music stops when the time of the round is over

#### Scenario: A catch as the finale begins
- **WHEN** a mouse is caught in the moment the finale begins
- **THEN** both the catch and the notice can be read
