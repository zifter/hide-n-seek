# Spec Delta

## ADDED Requirements

### Requirement: Rooms play the default level
Every new room SHALL play the default level, grandma's house, whether it is created for friends or
for solo play and whatever bot settings the server has. The level's tier SHALL be picked per round
from the players in it: S for 2-5 players, M for 6-8, and L and LG alternating for 9-10. Only a
development build MAY ask for another shipped level.

#### Scenario: Room created at the plain URL
- **WHEN** a visitor creates a room on the production site without any URL parameters
- **THEN** the room, its lobby and its rounds play grandma's house

#### Scenario: Tier by player count
- **WHEN** a round starts with 3 players, and another with 6 players
- **THEN** the first round plays tier S and the second tier M

#### Scenario: Room stored before the change
- **WHEN** a room stored without a level loads between rounds
- **THEN** it plays grandma's house from then on

#### Scenario: Room stored mid-round before the change
- **WHEN** a room stored without a level loads while a round is running
- **THEN** that round ends as interrupted with no points, and the room plays grandma's house from then on

#### Scenario: Level override in production
- **WHEN** a request to create a room on the production site names another shipped level
- **THEN** the room plays grandma's house
