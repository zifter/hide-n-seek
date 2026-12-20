# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
