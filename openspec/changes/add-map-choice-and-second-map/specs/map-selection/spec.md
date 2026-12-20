# Spec Delta: map-selection

## Purpose

Which maps a room or a solo game can play, who chooses the map and when, the «Random» option,
and the player range and tiers each map declares.

## ADDED Requirements

### Requirement: Public maps
The game SHALL offer every map that is marked public. Each map SHALL declare a display name in
both languages, a player range, and the tier for every player count in its range. Grandma's house
SHALL stay the default map. A map that is not public SHALL be playable only in development.

#### Scenario: A hidden map in production
- **WHEN** a production client asks for a map that is not public
- **THEN** the server refuses, and the room keeps its current choice

#### Scenario: A new room
- **WHEN** a host creates a room and changes nothing
- **THEN** the first round plays grandma's house

### Requirement: The host chooses the next map
In a room, only the host SHALL choose the map, in the lobby or between rounds, from the public
maps whose player range includes the current number of players, or «Random». The choice SHALL
apply from the next round start; a round in progress SHALL finish on its own map. Every player,
including late joiners and players who reconnect, SHALL see the current map and the next one.

#### Scenario: The host picks the halt
- **WHEN** the host of a room with 6 players picks the halt on the results screen
- **THEN** every player sees the halt as the next map, and the next round plays it at the tier for 6 players

#### Scenario: A player who is not the host
- **WHEN** a player who is not the host sends a map choice
- **THEN** the server rejects it and nothing changes

#### Scenario: Too few players for a map
- **WHEN** a map needs at least 4 players and the room has 3
- **THEN** the map is shown disabled with its player range, and a forced request is rejected

#### Scenario: Players leave before the round starts
- **WHEN** the chosen map no longer fits the player count at round start
- **THEN** the round plays the default map, and the lobby shows a short notice

### Requirement: Random map
When «Random» is chosen, the server SHALL pick the map at each round start among the public maps
that fit the player count, preferring a map different from the last round when there are two or
more, and SHALL announce the map to everyone when the round starts. «Random» SHALL stay chosen
for the following rounds.

#### Scenario: Two random rounds
- **WHEN** «Random» is chosen, two maps fit and the last round played the house
- **THEN** the next round plays the other map, and the round intro names it for every player

### Requirement: Solo chooses the map
The solo setup SHALL include the map choice, with the same public maps and «Random», and SHALL
remember it on the device with the other solo settings.

#### Scenario: Solo on the halt
- **WHEN** a player picks the halt in the solo panel and starts with 5 bots
- **THEN** the solo room plays the halt at the tier for 6 players, and the panel shows the halt next time

### Requirement: Every shipped map passes its own checks
Each shipped map SHALL have its own committed level check result, and bots SHALL run on a map only
when that map's result matches the map the server is running.

#### Scenario: One map changed
- **WHEN** a change edits only the halt's level data
- **THEN** only the halt's checks run again, and the house keeps its result

#### Scenario: A map whose check result is stale
- **WHEN** the server runs a map whose committed check result no longer matches it
- **THEN** solo play on that map is unavailable and the room plays without bots, while other maps are unaffected
