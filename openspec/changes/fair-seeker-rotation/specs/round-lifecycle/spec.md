# Spec Delta: round-lifecycle

## MODIFIED Requirements

### Requirement: Seeker rotation
At the start of each round, the server SHALL choose the seeker by rotating through connected
players in join order, so that every player seeks once before anyone seeks twice. All other
connected players SHALL be hiders. Players in their grace period at round start sit the round
out as spectators. Bots take part in the rotation when the room allows bots to seek, and also when
only one human is connected, so that a player alone with bots does not seek every round.

#### Scenario: Three rounds with three players
- **WHEN** players A, B, C (joined in that order) play three rounds
- **THEN** the seekers are A, B and C, one per round

#### Scenario: Next seeker disconnected
- **WHEN** the player next in rotation is not connected when a round starts
- **THEN** the server skips them and picks the next connected player

#### Scenario: A player alone with bots
- **WHEN** one human plays with three bots in a room where bots do not seek, and the seeker rotates
- **THEN** the human seeks in one round of every four, and the bots take the other rounds in turn

#### Scenario: A player is left alone with bots
- **WHEN** two humans have played several rounds with bots that do not seek, and one human leaves
- **THEN** each bot seeks once, and then the remaining human seeks again
