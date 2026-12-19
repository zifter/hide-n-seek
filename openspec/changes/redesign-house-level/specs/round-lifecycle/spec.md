# Spec Delta

## MODIFIED Requirements

### Requirement: Seeking phase
After the hiding phase, the server SHALL start a seeking phase whose length depends on the
players in the round: 120 s for 2-4, 125 s for 5, 150 s for 6, 160 s for 7, 175 s for 8, 200 s
for 9 and 210 s for 10 (playtest-tuned constants, sized so that a seeker can visit every open
hiding spot of the round's play-area tier once and keep at least a quarter of the time). The
seeker can move and catch hiders.

#### Scenario: Hiding phase ends
- **WHEN** the 30-second hiding phase deadline passes in a round with 10 players
- **THEN** all clients switch to the seeking phase with a 210-second countdown

#### Scenario: Four players
- **WHEN** a round starts with 4 players
- **THEN** the seeking phase lasts 120 seconds
- **AND** the seeker's view is restored and movement is allowed
