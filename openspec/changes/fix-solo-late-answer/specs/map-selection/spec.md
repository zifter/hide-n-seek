# Spec Delta: map-selection

## ADDED Requirements

### Requirement: A late solo answer acts only on an open panel
When the server answers a solo request after the player has left the solo panel, the client SHALL
neither reopen the panel nor enter the created room. When a refusal leaves exactly one map for bots,
the panel SHALL name the map that the next start plays.

#### Scenario: A refusal after Back
- **WHEN** a player starts solo, goes back to the title, and the server then refuses the map
- **THEN** the title stays on screen and the solo panel does not reopen

#### Scenario: A room after Back
- **WHEN** a player starts solo, goes back to the title, and the server then creates the room
- **THEN** the client stays on the title and does not join the room

#### Scenario: One map left
- **WHEN** a refusal leaves one map that bots can play
- **THEN** the panel says which map the next start plays
