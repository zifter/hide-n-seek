## ADDED Requirements

### Requirement: Cheese runs by hider bots
At most one hider bot of a room SHALL fetch cheese at a time, and between two runs there SHALL be a rest that
is longer on easier levels. It SHALL leave its disguise first, and when it
sees the seeker near and looking its way it SHALL let go of the piece and run, unless a mouse hole is much
nearer than the seeker.

#### Scenario: The cat appears on the way
- **WHEN** a hider bot with cheese sees the seeker near and facing it, far from any mouse hole
- **THEN** it drops the piece and flees

#### Scenario: Two calm bots
- **WHEN** two hider bots have not seen the seeker for their calm time
- **THEN** one of them goes for cheese and the other stays hidden, also for a while after the first one is done

### Requirement: Bots do not get stuck behind furniture
A bot SHALL take a straight way only if its whole body fits through, also where the furniture between is
narrower than the bot.

#### Scenario: Behind a chair
- **WHEN** a chase ends with the bot cat right behind a chair
- **THEN** it walks around the chair and goes on searching
