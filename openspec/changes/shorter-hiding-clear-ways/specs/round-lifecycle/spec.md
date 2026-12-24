## MODIFIED Requirements

### Requirement: Hiding phase
Each round SHALL start with a 15-second hiding phase, in every house and with any number of players. During it, hiders spawn at
hider spawn points and move freely; the seeker is held at the seeker spawn point with a blacked-out screen and a countdown. From
every hider spawn point of every house a hider SHALL have several hiding spots within that time. Every text that names the time
SHALL name the real one.

#### Scenario: Round starts
- **WHEN** the host starts a round
- **THEN** all clients enter the hiding phase with a 15-second countdown
- **AND** the seeker's screen is fully dark except the countdown and role label

#### Scenario: Seeker tries to catch while hiding phase runs
- **WHEN** the seeker sends a catch attempt during the hiding phase
- **THEN** the server rejects it

### Requirement: Seeking phase
After the hiding phase, the server SHALL start a seeking phase whose length depends on the
players in the round: 100 s for 2-3, 110 s for 4, rising evenly to 210 s for 10 (playtest-tuned
constants). The seeker can move and catch hiders.

#### Scenario: Hiding phase ends
- **WHEN** the 15-second hiding phase deadline passes in a round with 10 players
- **THEN** all clients switch to the seeking phase with a 210-second countdown

#### Scenario: Four players
- **WHEN** a round starts with 4 players
- **THEN** the seeking phase lasts 110 seconds
- **AND** the seeker's view is restored and movement is allowed
