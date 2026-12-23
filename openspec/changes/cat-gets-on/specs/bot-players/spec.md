## ADDED Requirements

### Requirement: A seeker bot that does not get on goes another way
When a seeker bot has been walking or chasing for 4 seconds without a look around or a swing and is still within 1.7 m, it SHALL
give up its goal and its way, and SHALL search elsewhere by a way that begins at another waypoint. A way SHALL NOT begin with a
waypoint the bot has already passed.

#### Scenario: A mouse beyond a corner
- **WHEN** a seeker bot on its way sees a mouse that it can only reach round something
- **THEN** it goes on to the mouse without turning back to the last waypoint

#### Scenario: Standing in a corner
- **WHEN** a chase ends in a corner from which no waypoint is in a straight line
- **THEN** the seeker bot leaves the corner within 5 seconds

#### Scenario: Any place
- **WHEN** a seeker bot stands anywhere it can get to, in any layout of the house
- **THEN** the waypoint its next way begins with is one it gets to from there

#### Scenario: Nothing helps
- **WHEN** a seeker bot cannot move for whatever reason
- **THEN** it tries another goal by another waypoint every few seconds
