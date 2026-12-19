# Spec Delta

## Purpose

Defines how a game round runs from start to results: who seeks, how long each phase lasts,
who wins and how points are awarded. The room server owns all of it.

## ADDED Requirements

### Requirement: Server-owned round state
The room server SHALL be the only authority for the current phase, phase deadlines, roles,
caught status and scores. Clients SHALL display timers from server deadlines and SHALL NOT
change phases on their own.

#### Scenario: Client clock is wrong
- **WHEN** a client's local clock is several minutes off
- **THEN** the countdown it shows still matches the server deadline within one second

### Requirement: Seeker rotation
At the start of each round, the server SHALL choose the seeker by rotating through connected
players in join order, so that every player seeks once before anyone seeks twice. All other
connected non-spectating players SHALL be hiders.

#### Scenario: Three rounds with three players
- **WHEN** players A, B, C (joined in that order) play three rounds
- **THEN** the seekers are A, B and C, one per round

#### Scenario: Next seeker disconnected
- **WHEN** the player next in rotation is not connected when a round starts
- **THEN** the server skips them and picks the next connected player

### Requirement: Hiding phase
Each round SHALL start with a 45-second hiding phase. During it, hiders spawn at hider spawn
points and move freely; the seeker is held at the seeker spawn point with a blacked-out screen
and a countdown.

#### Scenario: Round starts
- **WHEN** the host starts a round
- **THEN** all clients enter the hiding phase with a 45-second countdown
- **AND** the seeker's screen is fully dark except the countdown and role label

#### Scenario: Seeker tries to catch while hiding phase runs
- **WHEN** the seeker sends a catch attempt during the hiding phase
- **THEN** the server rejects it

### Requirement: Seeking phase
After the hiding phase, the server SHALL start a 180-second seeking phase in which the seeker
can move and catch hiders.

#### Scenario: Hiding phase ends
- **WHEN** the 45-second hiding phase deadline passes
- **THEN** all clients switch to the seeking phase with a 180-second countdown
- **AND** the seeker's view is restored and movement is allowed

### Requirement: Round end conditions
The round SHALL end when the seeker has caught every hider (seeker wins) or when the seeking
time runs out (hiders still in play win). If the seeker leaves for longer than the reconnect
window, the round ends with no winner. If no hider is left connected, the round ends as a
seeker win.

#### Scenario: All hiders caught
- **WHEN** the seeker catches the last hider still in play
- **THEN** the round ends immediately and the seeker is announced as the winner

#### Scenario: Time runs out
- **WHEN** the seeking deadline passes with at least one hider not caught
- **THEN** the round ends and the remaining hiders are announced as winners

#### Scenario: Seeker leaves
- **WHEN** the seeker is disconnected longer than the reconnect window during a round
- **THEN** the round ends with no winner and no seeker points

### Requirement: Scoring
Each hider SHALL earn 1 point for every full 30 seconds of the seeking phase survived and 2
bonus points for surviving to the end. The seeker SHALL earn 3 points per hider caught and 2
bonus points for catching everyone. Scores add up across rounds in the room.

#### Scenario: Hider caught after 95 seconds
- **WHEN** a hider is caught 95 seconds into the seeking phase
- **THEN** that hider earns 3 points for the round

#### Scenario: Seeker catches all three hiders
- **WHEN** the seeker catches all 3 hiders
- **THEN** the seeker earns 11 points for the round

### Requirement: Results screen
After each round, all players SHALL see a results screen with the winner side, each player's
round points, the cumulative leaderboard, and who was caught and when. The host can start the
next round or return everyone to the lobby.

#### Scenario: Round ends
- **WHEN** a round ends for any reason
- **THEN** every client shows the results screen with the same data
- **AND** only the host sees the "Next round" and "Back to lobby" buttons

#### Scenario: Host starts next round
- **WHEN** the host presses "Next round"
- **THEN** a new round begins with the next seeker in rotation and scores carried over
