## MODIFIED Requirements

### Requirement: Hider forfeit
A hider whose grace period expires during a round, or who leaves the room on purpose, SHALL forfeit at that moment. A forfeited
hider is no longer in play, earns no points for the round, and gives the seeker no catch points. If every
remaining hider is caught or has forfeited, the round ends at once.

#### Scenario: Last uncaught hider forfeits
- **WHEN** 2 of 3 hiders are caught and the third hider's grace period expires
- **THEN** the round ends as a seeker win
- **AND** the seeker earns catch points for 2 hiders and no all-caught bonus

#### Scenario: All hiders forfeit
- **WHEN** every hider forfeits before any catch
- **THEN** the round ends with no winner and no points

#### Scenario: A hider leaves on purpose
- **WHEN** a hider confirms "Leave room" 20 s after the start of seeking
- **THEN** the counts of everybody go down at once and the results say 0:20 for that hider

## ADDED Requirements

### Requirement: Results tell of a rescue
The results SHALL say of a mouse that was caught, freed and not caught again that it was caught and rescued, and SHALL not call it
"never caught". Its points SHALL not change. The status SHALL be readable in full in every language and size.

#### Scenario: Freed mouse
- **WHEN** a friend frees a caged mouse and it is free until the end
- **THEN** its line says "caught, then rescued"
