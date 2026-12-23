## ADDED Requirements

### Requirement: A seeker bot does not forget a mouse in plain view at a glance away
What a seeker bot has seen of a still mouse in plain view within 4 m SHALL count on when the mouse comes back into its view at the
same place within 2 seconds; the time out of view SHALL NOT count. A seeker bot SHALL look down at a mouse right before its feet.

#### Scenario: The head goes from side to side
- **WHEN** a seeker bot walks through a room and a still mouse on the open floor is in its view several times for a moment
- **THEN** it notices the mouse once these moments together are as long as it takes to notice it

#### Scenario: Right before its feet
- **WHEN** a seeker bot walks up to a still mouse on the open floor
- **THEN** it sees the mouse again before it walks over it, although the mouse is below its level view

#### Scenario: Behind the cat
- **WHEN** a mouse sits behind a seeker bot, or shows only a little of itself
- **THEN** nothing changes: the bot does not see the one, and notices the other only in one look
