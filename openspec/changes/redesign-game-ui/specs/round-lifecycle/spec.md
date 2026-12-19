# Spec Delta

## ADDED Requirements

### Requirement: Round statistics for awards
The room SHALL count per round, for each hider, the pranks made as a ghost and the total time
disguised, and for the seeker the net swings and the swings that caught someone, outside the
stored room state. The counters SHALL travel in the existing checkpoints and be added to the
results with the actual seeking time when the round ends, without new messages and without extra
storage writes.

#### Scenario: Missed swing
- **WHEN** the seeker swings and catches nobody
- **THEN** the swing is counted and the room state is neither written nor broadcast because of it

#### Scenario: Prank
- **WHEN** a ghost pranks
- **THEN** the prank is counted without any room state write caused by the count

#### Scenario: Results after an early win
- **WHEN** the mice win by cheese 60 seconds into seeking, after 6 swings with 2 hits
- **THEN** the results carry 6 swings, 2 hits and an actual seeking time of 60 seconds

#### Scenario: Restart
- **WHEN** the room restarts from a checkpoint during seeking
- **THEN** the counters continue from the checkpoint, and after a cold restart the results mark them partial
