## ADDED Requirements

### Requirement: Rounds with a cage
With the cage, the round SHALL end with a seeker win as soon as no hider is in play, also while some are in the cage. When
the seeking deadline passes with a hider in play, the hiders win, and one in the cage counts as caught. The seeker SHALL score each
hider once in a round, and the points for all of them only if none is in play at the end. A hider's survival SHALL count up to its
last catch.

#### Scenario: Nobody is left to help
- **WHEN** two hiders are in the cage and the last one in play is caught
- **THEN** the round ends at once and the seeker wins

#### Scenario: Caught, freed and caught again
- **WHEN** the seeker catches the same hider twice
- **THEN** it scores that hider once
