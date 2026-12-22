## ADDED Requirements

### Requirement: The map of the next round is known early

The server SHALL choose the map of the next round when a round ends and SHALL tell every client its id. It SHALL
choose again when the number of players changes between rounds. The map of a round SHALL NOT change during it.

#### Scenario: Round over

- **WHEN** a round ends
- **THEN** the results already name the map of the next round, and clients begin to load it

#### Scenario: A deploy without that map

- **WHEN** the server restarts during a round with a version that no longer has its map
- **THEN** the round ends without a winner

### Requirement: A round waits for its map

A round that has been started SHALL begin when every connected player has loaded its map, and at the latest
after 10 seconds. While it waits, the players SHALL see that the house is loading.

#### Scenario: One slow player

- **WHEN** the host starts a round and one of the players is still loading
- **THEN** the round begins for everybody at the moment that player is ready

#### Scenario: Very slow player

- **WHEN** 10 seconds have passed and a player is still loading
- **THEN** the round begins

#### Scenario: Slow player gone

- **WHEN** the only player who is still loading drops out
- **THEN** the round begins without that player, or the room returns to the lobby if too few are left
