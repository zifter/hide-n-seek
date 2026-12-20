# Spec Delta

## ADDED Requirements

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
