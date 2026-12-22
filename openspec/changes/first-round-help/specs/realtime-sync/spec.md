## MODIFIED Requirements

### Requirement: Restricted spectator view
Late joiners SHALL receive only the map, the seeker's state, the timer and the scoreboard until
the round ends. They SHALL NOT receive any hider or ghost states, any catch, or which mice are caught:
in their room view every mouse of the round reads as a hider.

#### Scenario: Second-tab scouting
- **WHEN** a hider opens the room in a second tab during the seeking phase
- **THEN** the second tab joins as a restricted spectator and its messages contain no hider positions

#### Scenario: A catch while somebody watches
- **WHEN** the cat catches one of two mice while a late joiner watches
- **THEN** the late joiner gets no catch message and its room view does not change
