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
