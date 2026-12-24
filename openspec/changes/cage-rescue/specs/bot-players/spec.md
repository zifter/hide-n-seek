## ADDED Requirements

### Requirement: Bots and the cage
Bots SHALL use the cage by the same rules as people. Hider bots SHALL go to free others when they have not seen the seeker for a
while, know of no seeker near the cage and have the time, one bot at a time. The more hiders
there are, the longer they SHALL wait before they go, by the difficulty. A seeker bot SHALL hear the cage like a person and go to
look at times, more often on harder levels, and SHALL NOT stay there.

#### Scenario: The cat is far
- **WHEN** a hider bot sits in the cage and no seeker is to be seen for a while
- **THEN** another hider bot goes there and opens it

#### Scenario: The cat is at the cage
- **WHEN** hider bots know that the seeker is beside the cage
- **THEN** none of them opens it
