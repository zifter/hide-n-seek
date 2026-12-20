# round-lifecycle Specification

## Purpose

Defines how a game round runs from start to results: who seeks, how long each phase lasts,
who wins and how points are awarded. The room server owns all of it.

## Requirements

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
When several deadlines are due when the server checks, it SHALL apply them by their own
timestamps, not by arrival. Identical timestamps go in this order: grace expiries by join order,
then the phase end. After each one the server checks end conditions. The first one met ends the
round, and later deadlines do not apply to it.

#### Scenario: Seeker grace and seeking deadline at the same moment
- **WHEN** the seeker disconnected at 150.0 s into seeking, so their grace ends at 180.0 s, exactly when the seeking deadline passes, and no earlier event ended the round
- **THEN** the grace expiry applies first and the round is aborted with no winner: the seeker gets nothing and hiders in play keep their points so far without the survival bonus

#### Scenario: Deadlines checked late
- **WHEN** the server processes the seeker's grace expiry (179.0 s) and the seeking deadline (180.0 s) in one late check at 181.0 s
- **THEN** the grace expiry at 179.0 s applies first and aborts the round, and the seeking deadline does not apply

#### Scenario: Last hider's grace and seeking deadline at the same moment
- **WHEN** one hider was caught earlier, the only other hider's grace ends exactly at the seeking deadline, and the seeker is connected
- **THEN** the hider forfeits first and the round ends as a seeker win without the all-caught bonus

#### Scenario: Everyone offline when time runs out
- **WHEN** all players went offline 10 seconds before the seeking deadline, so all are still within their grace periods when it passes, and no hider was removed before
- **THEN** the round ends as a hider win and the hiders still in play get their survival points

#### Scenario: Everyone offline and graces expire together
- **WHEN** players A (hider), B (seeker) and C (hider), joined in that order, all disconnect at 60.0 s into seeking with nobody caught, so all three graces end at 90.0 s
- **THEN** A forfeits first, then B's expiry aborts the round with no winner and no points, and C's expiry only removes C from the room
- **AND** replaying the same batch gives the same result

### Requirement: Seeker rotation
At the start of each round, the server SHALL choose the seeker by the room's seeker mode: take
turns (the default), always the host, or never the host. All other players in the round SHALL be
hiders. Players in their grace period at round start sit the round out as spectators.

#### Scenario: Take turns
- **WHEN** the seeker mode is take turns
- **THEN** the seeker rotates through connected humans in join order, every human seeks once
  before anyone seeks twice, and bots join the rotation after the humans only when the host allows
  bots to seek

#### Scenario: Always or never the host
- **WHEN** the seeker mode is always the host
- **THEN** the host seeks every round
- **WHEN** the seeker mode is never the host
- **THEN** the seeker rotates through the other humans in join order, and through the bots too only when the host allows bots to seek

#### Scenario: Three rounds with three players
- **WHEN** players A, B, C (joined in that order) play three rounds with no bots
- **THEN** the seekers are A, B and C, one per round

#### Scenario: Next seeker disconnected
- **WHEN** the player next in rotation is not connected when a round starts
- **THEN** the server skips them and picks the next connected player

#### Scenario: Bots do not seek by default
- **WHEN** two humans and three bots play two rounds in take-turns mode with bots not allowed to seek
- **THEN** the two humans seek one round each and no bot seeks

#### Scenario: Solo mouse
- **WHEN** the host plays alone with 3 bots in "never the host" mode with bots allowed to seek (as "Play solo" as a mouse sets it) for three rounds
- **THEN** each bot seeks once and the host is a mouse in every round

#### Scenario: Never the host while bots may not seek
- **WHEN** the host, one other human and three bots play in "never the host" mode with bots not allowed to seek
- **THEN** the other human seeks every round and no bot ever seeks

### Requirement: Hiding phase
Each round SHALL start with a 30-second hiding phase. During it, hiders spawn at hider spawn
points and move freely; the seeker is held at the seeker spawn point with a blacked-out screen
and a countdown.

#### Scenario: Round starts
- **WHEN** the host starts a round
- **THEN** all clients enter the hiding phase with a 30-second countdown
- **AND** the seeker's screen is fully dark except the countdown and role label

#### Scenario: Seeker tries to catch while hiding phase runs
- **WHEN** the seeker sends a catch attempt during the hiding phase
- **THEN** the server rejects it

### Requirement: Seeking phase
After the hiding phase, the server SHALL start a seeking phase whose length depends on the
players in the round: 100 s for 2-3, 110 s for 4, rising evenly to 210 s for 10 (playtest-tuned
constants). The seeker can move and catch hiders.

#### Scenario: Hiding phase ends
- **WHEN** the 30-second hiding phase deadline passes in a round with 10 players
- **THEN** all clients switch to the seeking phase with a 210-second countdown

#### Scenario: Four players
- **WHEN** a round starts with 4 players
- **THEN** the seeking phase lasts 110 seconds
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

### Requirement: Cheese victory ends the round
The round SHALL also end at once as a hider win when the third cheese piece is delivered (see
cheese-heist). Within one server check, the delivery and other deadlines are applied in their
timestamp order like any other event.

#### Scenario: Delivery and timeout together
- **WHEN** the third piece is delivered at 179.9 s and the seeking deadline is at 180.0 s
- **THEN** the delivery applies first and the round ends as a cheese victory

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
A round still running SHALL end with no winner when the seeker's grace period expires. The
seeker gets nothing, and hiders still in play keep the points they earned up to then, with no
survival bonus. Everyone going offline ends the round only through that seeker expiry; if earlier
forfeits already ended it, that outcome stands.
After an aborted round, the room goes to the results screen, or to the lobby if nobody is left.

#### Scenario: Seeker leaves
- **WHEN** the seeker's grace period expires halfway through seeking, after one cheese delivery
- **THEN** the round ends with no winner, the seeker gets nothing, and the hiders in play keep their survival points so far and their cheese points, without the survival bonus

#### Scenario: Everyone goes offline
- **WHEN** the seeker and both hiders disconnect at 20.0 s into seeking and none returns, so every grace ends at 50.0 s
- **THEN** the round ends at 50.0 s with no winner, whichever expiry applies first by join order; hiders who forfeited first get nothing, and hiders still in play when the seeker's expiry applies keep their points so far
- **AND** the room returns to the lobby state with no players, and the room expiry timer runs

#### Scenario: Hiders time out before the seeker
- **WHEN** both hiders disconnect at 20.0 s, the seeker at 25.0 s, one hider was caught at 10.0 s, and nobody returns
- **THEN** at 50.0 s the last hider forfeits and the round ends as a seeker win, and the seeker's expiry at 55.0 s only removes the seeker

### Requirement: Simultaneous player events
The server SHALL handle player events one at a time in the order they reach it, applying passed
deadlines before each one. Events that land in the same server step are ordered by arrival. The
first event changes the state that the next one sees.

#### Scenario: Delivery and catch in the same instant
- **WHEN** a carrier's move into a mouse hole reaches the server just before a swing that would catch them resolves
- **THEN** the piece is delivered first, and the swing then catches a hider who carries nothing, so there is no cheese-recovery point

#### Scenario: Catch first
- **WHEN** the swing resolution is handled before the carrier's move into the hole
- **THEN** the carrier is caught, the cheese drops, and the later move is ignored because the player is now a ghost

#### Scenario: Trap and catch together
- **WHEN** a hider triggers a mousetrap with the same move that ends inside a resolving swing
- **THEN** the trap triggers first, and the catch then applies to the held hider

### Requirement: Scoring
Hiders SHALL earn 1 point per full sixth of the seeking phase survived (6 for all of it,
at any length) and 2 for surviving to the end. The seeker SHALL earn 3 per hider caught, 2 if
all were caught, and 1 per carrier caught with cheese. Cheese rewards are in cheese-heist.

#### Scenario: Hider caught after 95 seconds
- **WHEN** a hider is caught 95 seconds into a 210-second seeking phase (sixths of 35 s)
- **THEN** that hider earns 2 points for the round

#### Scenario: Same time, shorter phase
- **WHEN** a hider is caught 95 seconds into a 110-second seeking phase
- **THEN** that hider earns 5 points for the round

#### Scenario: Full survival at any length
- **WHEN** a hider survives a 110-second seeking phase, and another survives a 210-second one
- **THEN** each earns 6 survival points plus the 2-point bonus

#### Scenario: Seeker catches all three hiders
- **WHEN** the seeker catches all 3 hiders
- **THEN** the seeker earns 11 points for the round

### Requirement: Results screen
After each round, all players SHALL see a results screen with the winner side (or "no winner",
or "cheese victory"), each player's round points, cheese deliveries, the leaderboard, who was
caught, forfeited, and when, and, with the room economy, wallets and the shop. The host can start the next round or return everyone to the lobby.

#### Scenario: Round ends
- **WHEN** a round ends for any reason
- **THEN** every client shows the results screen with the same data
- **AND** only the host sees the "Next round" and "Back to lobby" buttons

#### Scenario: Host starts next round
- **WHEN** the host presses "Next round"
- **THEN** a new round begins with the next seeker in rotation and scores carried over

### Requirement: Round statistics for awards
The room SHALL count per round, in memory only, the pranks and the time disguised of each hider,
and the net swings and hits of the seeker. On every round end with results it SHALL add them to
the results, with the actual seeking time and each caught mouse's ghost time in milliseconds,
without new messages or extra storage writes. Counters of a round restored after a restart SHALL
be marked partial.

#### Scenario: Missed swing
- **WHEN** the seeker swings and catches nobody
- **THEN** the swing is counted and the room state is neither written nor broadcast because of it

#### Scenario: Prank
- **WHEN** a ghost pranks
- **THEN** the prank is counted without any room state write caused by the count

#### Scenario: Early win
- **WHEN** the mice win by cheese 60 seconds into seeking, after 6 swings with 2 hits
- **THEN** the results carry 6 swings, 2 hits and an actual seeking time of 60,000 ms

#### Scenario: Ghost time
- **WHEN** a mouse is caught 55 seconds into a 60-second seeking phase that runs to its end
- **THEN** that mouse's ghost time in the results is 5,000 ms

#### Scenario: Deadline and grace endings
- **WHEN** a round ends at the seeking deadline, or because the seeker's grace expired
- **THEN** the results carry the counters of that round

#### Scenario: Restart after a prank
- **WHEN** a ghost pranks and the room restarts before the next checkpoint
- **THEN** the round continues and its results mark the counters partial

#### Scenario: Cold abort during hiding
- **WHEN** the room restarts 20 seconds into a round, during hiding, without a usable checkpoint, and aborts it as cold
- **THEN** the results mark the counters partial, carry an actual seeking time of 0 ms and give no awards

### Requirement: Rounds with bots and offline humans
In a round that includes bots, a round SHALL need at least one connected human to start, and bots
SHALL act only while at least one human is connected. When the last connected human's grace expires
during the round, the round SHALL end at that expiry with no winner and no points for anyone, staged
cheese points SHALL be dropped, and the bots SHALL be removed. Rounds without bots keep the existing
rules.

#### Scenario: Bot seeker and the human leaves
- **WHEN** the only human, a mouse, disconnects during seeking against a bot seeker and does not return
- **THEN** the bots freeze, and when the human's grace ends the round ends with no winner, nobody scores, and the room is empty

### Requirement: Precedence in rounds with bots
In a round that includes bots, deadlines, human messages and bot actions SHALL be applied in
timestamp order: a deadline at its time, a human message at its arrival, a bot action at the tick
that produced it. Only on an exact tie SHALL grace expiries come first, then the phase deadline, then
player and bot actions. The result SHALL not depend on how late the server processes the
deadlines. A bot that leaves at the round end SHALL be scored before it leaves.

#### Scenario: Grace expiry and deadline at the same millisecond
- **WHEN** the only human's grace expires at exactly the same time as the seeking deadline
- **THEN** the round ends as "no humans left" with no points, not as a hider win

#### Scenario: Deadline first, processed late
- **WHEN** the seeking deadline is at 100.0 s, the only human's grace expires at 100.4 s, and the server first processes both at 105 s
- **THEN** the deadline applies first and the round ends as a hider win, and the grace expiry only removes the player

#### Scenario: Grace first, processed late
- **WHEN** the only human's grace expires at 99.6 s, the seeking deadline is at 100.0 s, and the server first processes both at 105 s
- **THEN** the round ends as "no humans left" with no points and the deadline is not applied

#### Scenario: Deadline while the human is away
- **WHEN** the only human is in grace and the seeking deadline passes before the grace ends
- **THEN** the round ends as a hider win by the normal rules, and frozen bot mice in play get survival points

#### Scenario: Bot delivery at the deadline
- **WHEN** a mouse bot reaches a mouse hole with cheese in a tick at or after the seeking deadline
- **THEN** the deadline is applied first and the delivery does not count

#### Scenario: Reserved bot at round end
- **WHEN** a bot reserved by a late-joining human finishes the round
- **THEN** the bot's points appear in that round's results, and the bot leaves afterwards

### Requirement: Bot mice keep the round going
The round end conditions SHALL count bot mice as hiders in play. When the last human mouse is caught
while bot mice are still in play, the round SHALL continue, and the caught human SHALL be a ghost
until the round ends.

#### Scenario: Last human mouse caught
- **WHEN** a bot seeker catches the only human mouse while two bot mice are still hidden
- **THEN** the round continues with the human as a ghost, and ends when both bot mice are caught, at the deadline, or by cheese victory
