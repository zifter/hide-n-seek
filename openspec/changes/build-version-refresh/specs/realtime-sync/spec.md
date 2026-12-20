# Spec Delta

## ADDED Requirements

### Requirement: Build ids in the session handshake
A client SHALL send its build id when it joins or rejoins, and the server SHALL send its build id in
the welcome. A reload of the page SHALL rejoin the same player and seat with the token the tab
kept, in the lobby and during a round.

#### Scenario: Reload in the lobby
- **WHEN** a player reloads the page in a lobby
- **THEN** the player rejoins with the same id, name, color and host role

#### Scenario: Reload during a round
- **WHEN** a player reloads the page during a round
- **THEN** the player rejoins in the same role, at the last position, and the round goes on
