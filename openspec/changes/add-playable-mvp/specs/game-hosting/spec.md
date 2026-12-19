# Spec Delta

## Purpose

Makes the game reachable on its own subdomain, with room deep links and a WebSocket endpoint,
served by one Cloudflare Worker that does not affect the owner's other sites.

## ADDED Requirements

### Requirement: Game served on its own subdomain
The game client SHALL be served over HTTPS at `https://<name>.zifter.dev/`, where the hostname
is one configuration value (the game name is not decided yet). The Worker SHALL not
be reachable through a `workers.dev` address or preview URLs.

#### Scenario: Hostname changes
- **WHEN** the configured hostname changes and the game is redeployed
- **THEN** the game, its room links and its Origin check all use the new hostname with no other edits

#### Scenario: Open the start page
- **WHEN** a visitor opens `https://<name>.zifter.dev/`
- **THEN** the start screen with "Create room" and "Join by code" loads

### Requirement: Room deep links
A path made of exactly 4 letters (`/<CODE>`, any case) SHALL open the client with that room code
filled in. Other unknown paths SHALL return 404.

#### Scenario: Open a room link
- **WHEN** a visitor opens `https://<name>.zifter.dev/ABCD`
- **THEN** the client loads and shows the join form for room `ABCD`

#### Scenario: Unknown path
- **WHEN** a visitor opens `https://<name>.zifter.dev/wp-admin`
- **THEN** the response is 404

### Requirement: Room API uses POST and WebSocket only
The Worker SHALL expose room creation and room lookup as POST endpoints and the room session as
a WebSocket endpoint. Room creation returns the code and the host ticket. Room lookup returns
whether the room exists, its phase, its player count and the colors already taken.

#### Scenario: Create a room
- **WHEN** the client sends a POST to create a room
- **THEN** the response contains a new room code and a one-use host ticket

#### Scenario: Look up a missing room
- **WHEN** the client sends a POST to look up room `ABCD` and the room has no state
- **THEN** the response says that the room does not exist

#### Scenario: GET on an API path
- **WHEN** anyone sends a GET request to the create or lookup endpoint
- **THEN** the response is 405 and no room is created or looked up

### Requirement: Origin check
The room API and the WebSocket endpoint SHALL accept only requests whose `Origin` header is
present and equal to `https://<name>.zifter.dev`. In development only, it SHALL also accept
the configured development origins: localhost, LAN addresses and a temporary test tunnel URL.
Requests with a missing or different `Origin` SHALL be rejected with 403.

#### Scenario: WebSocket from another site
- **WHEN** a page on another origin opens a WebSocket to the room endpoint
- **THEN** the Worker rejects the upgrade with 403

#### Scenario: Phone on the LAN in development
- **WHEN** a phone opens the development server through a LAN address listed in the development origins
- **THEN** the room API and WebSocket accept its requests

#### Scenario: Development origins in production
- **WHEN** a production request comes from a LAN address or a test tunnel URL
- **THEN** the Worker rejects it with 403

#### Scenario: Request without Origin
- **WHEN** a script sends a lookup POST with no `Origin` header
- **THEN** the Worker responds with 403

### Requirement: Abuse limits
The Worker SHALL limit room creation per client IP to about 10 rooms per minute (the limit is
counted per Cloudflare location, so it is approximate) and SHALL limit each WebSocket connection
to 30 incoming messages per second, closing connections that exceed it.

#### Scenario: Room creation flood
- **WHEN** the rate limiter reports that an IP is over its room-creation limit
- **THEN** the Worker responds with 429 and creates no room

#### Scenario: Message flood
- **WHEN** a connection sends 100 messages within one second
- **THEN** the server closes that connection with a rate-limit reason

### Requirement: Cache-friendly static assets
Hashed client assets SHALL be served with long-lived immutable caching, and the HTML entry
SHALL be revalidated on each load so a new deploy takes effect on reload.

#### Scenario: New deploy
- **WHEN** a new version is deployed and a player reloads the page
- **THEN** the player gets the new client version
