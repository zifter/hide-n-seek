# Spec Delta

## ADDED Requirements

### Requirement: Round statistics for awards
The room SHALL count per round, for each hider, the pranks made as a ghost and the total time
disguised, and for the seeker the net swings and the swings that caught someone. It SHALL keep the
counters with the round state and add them to each player's results entry when the round ends,
without new messages during the round and without extra storage writes.

#### Scenario: Ghost pranks counted
- **WHEN** a ghost pranks 3 times and the round ends
- **THEN** that player's results entry says 3 pranks

#### Scenario: Seeker swings
- **WHEN** the seeker swings 6 times and catches with 2 of them
- **THEN** the seeker's results entry says 6 swings and 2 hits

#### Scenario: Warm restart
- **WHEN** the room restarts from a recent checkpoint during seeking
- **THEN** the counters continue from the checkpoint values
