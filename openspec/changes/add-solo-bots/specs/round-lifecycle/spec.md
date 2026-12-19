# Spec Delta

## MODIFIED Requirements

### Requirement: Seeker rotation
At the start of each round, the server SHALL choose the seeker by the room's seeker mode:
- take turns (default): rotate through connected humans in join order, so that every human seeks
  once before anyone seeks twice; bots join the rotation after the humans only when the host
  allows bots to seek;
- always the host: the host seeks every round;
- never the host: rotate through the other players (bots and other humans) in join order.
All other players in the round SHALL be hiders. Players in their grace period at round start sit
the round out as spectators.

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
- **WHEN** the host plays alone with 3 bots in "never the host" mode for three rounds
- **THEN** each bot seeks once and the host is a mouse in every round

## ADDED Requirements

### Requirement: Rounds with bots and offline humans
A round SHALL need at least one connected human to start. During a round, bots SHALL act only while
at least one human is connected. If every human's grace expires during a round, the round SHALL
end with no winner at the last expiry, whatever the seeker is, and the bots SHALL be removed.

#### Scenario: Bot seeker and the human leaves
- **WHEN** the only human, a mouse, disconnects during seeking against a bot seeker and does not return
- **THEN** the bots freeze, and when the human's grace ends the round ends with no winner and the room is empty
