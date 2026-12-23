## ADDED Requirements

### Requirement: Echo visibility
The place and time of an echo wave SHALL go to every player. What it reached SHALL go only to the seeker, without player ids.
For a disguised hider that message SHALL carry only the moved middle of its blurred spot. The time of the next call SHALL go only
to the seeker, also when it reconnects. The order in which finds are sent SHALL NOT tell which hider is which. Each hider SHALL be
told by the server when the wave reaches it.

#### Scenario: A mouse in disguise is reached
- **WHEN** the wave reaches a disguised hider
- **THEN** the seeker's message has the middle of a spot, but not the hider's place, id, object or facing
- **AND** nobody else gets that message

#### Scenario: The seeker reconnects
- **WHEN** the seeker reconnects 10 s after a call
- **THEN** it is told when it may call again
