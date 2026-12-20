# Spec Delta

## MODIFIED Requirements

### Requirement: Cache-friendly static assets
Hashed client assets SHALL be served with long-lived immutable caching, and the HTML entry
SHALL be revalidated on each load so a new deploy takes effect on reload. Files that keep their
name across deploys (the art manifest) SHALL be revalidated too and SHALL never be immutable.

#### Scenario: New deploy
- **WHEN** a new version is deployed and a player reloads the page
- **THEN** the player gets the new client version

#### Scenario: Art manifest after a deploy
- **WHEN** a deploy changes the art and a returning player loads the game
- **THEN** the client gets the new art manifest, not a cached old one

## ADDED Requirements

### Requirement: Returning players get the new build
The client and the server SHALL each know their build id. When a player's page runs another build
than the server, the page SHALL reload itself on the title screen, in the lobby or on the results
screen, at most once per server build, and SHALL never reload during a round: there it SHALL offer
a reload and reload when the round is over. The page SHALL show its build in a small label outside
rounds.

#### Scenario: Deploy while in the lobby
- **WHEN** a new build is deployed while a player waits in a lobby and the page reconnects
- **THEN** the page reloads into the new build and the player is back in the same room and seat

#### Scenario: Deploy during a round
- **WHEN** a new build is deployed during a round and the page reconnects
- **THEN** the round goes on, the page offers a reload, and it reloads when the round is over

#### Scenario: Stale copy of the page
- **WHEN** a page reloaded for a new build still gets the old build
- **THEN** it offers a reload instead of reloading again

### Requirement: The loading screen never hangs
The page SHALL never stay on its loading screen without a way out: when the game's code fails to
load it SHALL retry once by itself and then offer a reload, and when the game has not started after
15 seconds it SHALL offer a reload.

#### Scenario: Code fails to load after a deploy
- **WHEN** the game's script fails to load on the first visit after a deploy
- **THEN** the page reloads once by itself and starts, or offers a reload if it fails again

#### Scenario: Slow start
- **WHEN** the game has not started 15 seconds after the page opened
- **THEN** the loading screen offers a reload while it keeps loading
