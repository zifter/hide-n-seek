# Spec Delta

## Purpose

Makes the game reachable on its own subdomain, with room deep links and a WebSocket endpoint,
served by one Cloudflare Worker that does not affect the owner's other sites.

## ADDED Requirements

### Requirement: Game served on game.zifter.dev
The game client SHALL be served over HTTPS at `https://game.zifter.dev/`. The Worker SHALL not
be reachable through a `workers.dev` address or preview URLs.

#### Scenario: Open the start page
- **WHEN** a visitor opens `https://game.zifter.dev/`
- **THEN** the start screen with "Create room" and "Join by code" loads

### Requirement: Room deep links
A path made of exactly 4 letters (`/<CODE>`, any case) SHALL open the client with that room code
filled in. Other unknown paths SHALL return 404.

#### Scenario: Open a room link
- **WHEN** a visitor opens `https://game.zifter.dev/ABCD`
- **THEN** the client loads and shows the join form for room `ABCD`

#### Scenario: Unknown path
- **WHEN** a visitor opens `https://game.zifter.dev/wp-admin`
- **THEN** the response is 404

### Requirement: Room endpoints
The Worker SHALL expose an HTTP endpoint to create a room, an HTTP endpoint to check if a room
exists, and a WebSocket endpoint for a room. All of them SHALL accept only requests whose Origin
is `https://game.zifter.dev` (or a local development origin in development).

#### Scenario: WebSocket from another site
- **WHEN** a page on another origin opens a WebSocket to the room endpoint
- **THEN** the Worker rejects the upgrade with 403

#### Scenario: Room existence check
- **WHEN** the client asks whether room `ABCD` exists and it has no state
- **THEN** the response says that the room does not exist

### Requirement: Abuse limits
The Worker SHALL limit room creation to 10 rooms per minute per client IP and SHALL limit each
WebSocket connection to 30 incoming messages per second, closing connections that exceed it.

#### Scenario: Room creation flood
- **WHEN** one IP requests an 11th new room within one minute
- **THEN** the Worker responds with 429

#### Scenario: Message flood
- **WHEN** a connection sends 100 messages within one second
- **THEN** the server closes that connection with a rate-limit reason

### Requirement: Cache-friendly static assets
Hashed client assets SHALL be served with long-lived immutable caching, and the HTML entry
SHALL be revalidated on each load so a new deploy takes effect on reload.

#### Scenario: New deploy
- **WHEN** a new version is deployed and a player reloads the page
- **THEN** the player gets the new client version
