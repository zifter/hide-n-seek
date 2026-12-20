# Spec Delta: map-selection

## Purpose

Which maps a room or a solo game can play, who chooses the map and when, the «Random» option, the
player range and tiers each map declares, and how a map is ready to be played.

## ADDED Requirements

### Requirement: Public maps
The game SHALL offer every map that is marked public. Each map SHALL declare a display name in
both languages, a player range, and the tier for every player count in its range. Grandma's house
SHALL stay the default map. A map that is not public SHALL be playable only in development.

#### Scenario: A hidden map in production
- **WHEN** a production client asks for a map that is not public
- **THEN** the server refuses with a reason, and the room keeps its current choice

#### Scenario: A new room
- **WHEN** a host creates a room and changes nothing
- **THEN** the first round plays grandma's house

### Requirement: The host chooses the next map
In a room, only the host SHALL choose the map, in the lobby or on the results screen, from the
public maps whose player range includes the connected players and that every connected client
supports, or «Random». The choice SHALL apply from the next round start; a round in progress SHALL
finish on its own map. Every player, including late joiners and players who reconnect, SHALL see
the current map and the next one.

#### Scenario: The host picks another map
- **WHEN** the host of a room with 6 players picks another public map on the results screen
- **THEN** every player sees it as the next map, and the next round plays it at that map's tier for 6 players

#### Scenario: A player who is not the host
- **WHEN** a player who is not the host sends a map choice
- **THEN** the server rejects it and nothing changes

#### Scenario: Too few players for a map
- **WHEN** a map needs at least 4 players and the room has 3
- **THEN** the map is shown disabled with its player range, and a forced request is rejected

#### Scenario: A client that cannot play the map
- **WHEN** a connected client does not support a feature the chosen map needs
- **THEN** the choice is refused with a reason naming the missing support

#### Scenario: An old client joins a running round
- **WHEN** a client without support for the current round's map joins or rejoins mid-round
- **THEN** the client is asked to update and reload, keeps its seat for after the reload, does not keep retrying, and the round continues unchanged

#### Scenario: A disabled map on a phone
- **WHEN** a map cannot be played by the players connected now
- **THEN** its reason is shown as text under the map row, not only on hover

### Requirement: The round start settles the map first
At round start the server SHALL settle the map together with the players who enter the round
before it fixes the tier, the random seed, the spawns and the timers. If the chosen map is no
longer eligible, the round SHALL play the default map and the lobby SHALL show why.

#### Scenario: Players leave before the round starts
- **WHEN** the chosen map no longer fits the player count at round start
- **THEN** the round plays the default map, its tier is computed for the default map, and the lobby shows a short notice

#### Scenario: Restore between rounds
- **WHEN** a room is restored from storage between rounds
- **THEN** the next round settles the same map and tier as it would have without the restore

#### Scenario: No map fits
- **WHEN** neither the chosen map nor the default map can be played by the entrants (for example, bots are present and no map is ready for them)
- **THEN** the round does not start, and the lobby or results panel shows the reason to the host

### Requirement: Random map
When «Random» is chosen, the server SHALL pick the map at each round start among the eligible
maps other than the last round's map whenever another eligible map exists, and SHALL announce the
map to everyone when the round starts. «Random» SHALL stay chosen for the following
rounds. Each map SHALL alternate its own large-round tiers (L and LG) by its own count of large
rounds, so «Random» never pins a map to one of them.

#### Scenario: Random in a room stored before map choice
- **WHEN** a room that already played the house before this change chooses «Random» with two maps eligible
- **THEN** the next round plays the other map

#### Scenario: Two random rounds
- **WHEN** «Random» is chosen, two maps are eligible and the last round played the house
- **THEN** the next round plays the other map, and the round intro names it for every player

#### Scenario: Large rounds under Random
- **WHEN** a room of 10 players plays four rounds on «Random» alternating between two maps with L and LG tiers
- **THEN** each map plays its L tier once and its LG tier once

### Requirement: Solo chooses the map
The solo setup SHALL include the map choice, with the same public maps and «Random», and SHALL
remember it on the device with the other solo settings. A map on which bots cannot run SHALL not
start a solo game; «Random» in solo SHALL pick only maps on which bots can run.

#### Scenario: Solo on a map without bot readiness
- **WHEN** a player starts solo on a map whose check result does not match what the server runs
- **THEN** solo does not start, the panel names the map as unavailable, and the other maps stay available

#### Scenario: Only one map is ready for bots
- **WHEN** bots can run only on a map that is not the default
- **THEN** the solo panel starts on that map, even though it shows no map choice

#### Scenario: A map that is not offered
- **WHEN** a solo request names a map that is not public on a production server
- **THEN** solo does not start, and the reply names the refused map

### Requirement: Bots run only on a ready map
Bots SHALL act in a round only when the round's own map passed its checks on this server, also in
a round restored from storage while another map passed.

#### Scenario: A restored round on a failed map
- **WHEN** a round with bots is restored on a map that no longer passes its checks, and another map passes
- **THEN** the bots in that round do not act, and the next round settles a map whose checks pass

### Requirement: Every shipped map passes its own checks
Each shipped map SHALL have its own committed level check result, bound to the exact physics and
checking code that the server runs, and bots SHALL run on a map only when that result matches.

#### Scenario: One map changed
- **WHEN** a change edits only one map's level data or modules
- **THEN** only that map's checks run again, and the other maps keep valid results that bots accept

#### Scenario: Physics changed without new results
- **WHEN** a change edits the shared physics and does not refresh the maps' results
- **THEN** the build fails before it can be deployed

### Requirement: Only the played map is downloaded
A client SHALL download the art of a map only when that map is settled for the round it is about to
play or is playing. The lobby SHALL preview every map without downloading its art.

#### Scenario: Random on a cold first visit
- **WHEN** a new player joins a lobby where «Random» is chosen
- **THEN** the client downloads only the shared art until the round's map is settled, then that map's art
