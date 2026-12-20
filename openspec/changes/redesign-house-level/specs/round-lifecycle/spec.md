# Spec Delta

## MODIFIED Requirements

### Requirement: Seeking phase
After the hiding phase, the server SHALL start a seeking phase whose length depends on the house
size of the round, chosen by the players in the round: 120 s for size S (2-5 players), 150 s for
size M (6-8) and 200 s for sizes L and LG (9-10, alternating) (playtest-tuned constants, sized so
that a seeker can visit every open hiding spot of the round's play-area tier once and keep at
least a quarter of the time). The seeker can move and catch hiders.

#### Scenario: Hiding phase ends
- **WHEN** the 30-second hiding phase deadline passes in a round with 10 players
- **THEN** all clients switch to the seeking phase with a 200-second countdown

#### Scenario: Four players
- **WHEN** a round starts with 4 players
- **THEN** the seeking phase lasts 120 seconds
- **AND** the seeker's view is restored and movement is allowed

#### Scenario: Seeking time by house size
- **WHEN** rounds start with 5, 6, 8 and 9 players
- **THEN** the seeking phases last 120, 150, 150 and 200 seconds
