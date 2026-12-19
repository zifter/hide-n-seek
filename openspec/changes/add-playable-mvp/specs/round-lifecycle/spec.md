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

### Requirement: Deadlines fire without traffic
Phase ends, grace expiries and room expiry SHALL take effect at their deadlines even when no
player sends anything. Before handling any player message, the server SHALL first apply every
deadline that has already passed, in deadline order. Applying a deadline twice SHALL have no
extra effect.

#### Scenario: Nobody sends anything when seeking time runs out
- **WHEN** all hiders stand still and the seeking deadline passes
- **THEN** the round ends at the deadline without waiting for a message

#### Scenario: Catch arrives after the deadline
- **WHEN** a catch attempt is processed after the seeking deadline has passed but before the round end was applied
- **THEN** the server ends the round first and rejects the catch

#### Scenario: Deadlines that do not change the alarm
- **WHEN** players send movement and the earliest deadline stays the same
- **THEN** the server does not re-schedule its alarm or write storage for those messages

#### Scenario: Deadline handled twice
- **WHEN** the same phase deadline is triggered twice
- **THEN** the phase advances once and scores are counted once

### Requirement: Simultaneous outcomes
When several deadlines are due at once, the server SHALL apply them in time order. Equal times
SHALL go in this order: grace expiries by join order, then the phase end. After each one it
checks the end conditions. The first condition met ends the round, and the rest of the batch
does not apply to that round.

#### Scenario: Seeker grace and seeking deadline at the same moment
- **WHEN** the seeker's grace period and the seeking deadline expire in the same batch
- **THEN** the round is aborted with no winner and no points

#### Scenario: Last hider's grace and seeking deadline at the same moment
- **WHEN** the last uncaught hider's grace period and the seeking deadline expire in the same batch, and one hider was caught earlier
- **THEN** the hider forfeits first and the round ends as a seeker win without the all-caught bonus

#### Scenario: Everyone offline when time runs out
- **WHEN** all players are offline but still within their grace periods when the seeking deadline passes
- **THEN** the round ends as a hider win and the hiders still in play get their survival points

#### Scenario: Everyone offline and graces expire together
- **WHEN** players A (hider), B (seeker) and C (hider), joined in that order, are all offline with nobody caught, and all three grace periods expire in the same batch
- **THEN** A forfeits first, then B's expiry aborts the round with no winner and no points, and C's expiry only removes C from the room
- **AND** replaying the same batch gives the same result

### Requirement: Seeker rotation
At the start of each round, the server SHALL choose the seeker by rotating through connected
players in join order, so that every player seeks once before anyone seeks twice. All other
connected players SHALL be hiders. Players in their grace period at round start sit the round
out as spectators.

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

### Requirement: Disconnected players during a round
A player in their grace period SHALL stay in the round. A disconnected hider stays at their
last accepted position and can still be caught. A disconnected seeker stays where they are,
and the round timers keep running.

#### Scenario: Hider's phone locks
- **WHEN** a hider disconnects during the seeking phase and the seeker reaches their last position within the grace period
- **THEN** the seeker can catch that hider as usual

#### Scenario: Seeker reconnects
- **WHEN** the seeker disconnects and rejoins within the grace period
- **THEN** the round continues with the same deadlines and caught list

### Requirement: Hider forfeit
A hider whose grace period expires during a round SHALL forfeit. A forfeited hider is no longer
in play, earns no points for the round, and gives the seeker no catch points. If every
remaining hider is caught or has forfeited, the round ends at once.

#### Scenario: Last uncaught hider forfeits
- **WHEN** 2 of 3 hiders are caught and the third hider's grace period expires
- **THEN** the round ends as a seeker win
- **AND** the seeker earns catch points for 2 hiders and no all-caught bonus

#### Scenario: All hiders forfeit
- **WHEN** every hider forfeits before any catch
- **THEN** the round ends with no winner and no points

### Requirement: Round end conditions
The round SHALL end with a seeker win when no hider is left in play and at least one was
caught, and with a hider win when the seeking deadline passes while at least one hider is in
play. Hiders in their grace
period at the deadline count as in play.

#### Scenario: All hiders caught
- **WHEN** the seeker catches the last hider still in play
- **THEN** the round ends immediately and the seeker is announced as the winner

#### Scenario: Time runs out
- **WHEN** the seeking deadline passes with at least one hider not caught
- **THEN** the round ends and the remaining hiders, including any in their grace period, are announced as winners

### Requirement: Aborted rounds
A round SHALL be aborted with no winner and no points for anyone when the seeker's grace period
expires, or when every player in the round is offline and the last grace period expires.
After an aborted round, the room goes to the results screen, or to the lobby if nobody is left.

#### Scenario: Seeker leaves
- **WHEN** the seeker's grace period expires during a round
- **THEN** the round ends with no winner and no points for anyone

#### Scenario: Everyone goes offline
- **WHEN** all players in a round disconnect and none returns before the last grace period expires
- **THEN** the round is aborted, the room returns to the lobby state, and the room expiry timer runs

### Requirement: Scoring
Each hider SHALL earn 1 point for every full 30 seconds of the seeking phase survived, and 2
bonus points for surviving to the end. The seeker SHALL earn 3 points per hider caught, and 2
bonus points if every hider of the round was caught. Scores add up across rounds in the room.

#### Scenario: Hider caught after 95 seconds
- **WHEN** a hider is caught 95 seconds into the seeking phase
- **THEN** that hider earns 3 points for the round

#### Scenario: Seeker catches all three hiders
- **WHEN** the seeker catches all 3 hiders
- **THEN** the seeker earns 11 points for the round

### Requirement: Results screen
After each round, all players SHALL see a results screen with the winner side (or "no winner"),
each player's round points, the cumulative leaderboard, and who was caught, forfeited, and
when. The host can start the next round or return everyone to the lobby.

#### Scenario: Round ends
- **WHEN** a round ends for any reason
- **THEN** every client shows the results screen with the same data
- **AND** only the host sees the "Next round" and "Back to lobby" buttons

#### Scenario: Host starts next round
- **WHEN** the host presses "Next round"
- **THEN** a new round begins with the next seeker in rotation and scores carried over
