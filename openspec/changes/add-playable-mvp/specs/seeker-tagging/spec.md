# Spec Delta

## Purpose

Defines how the seeker catches a hider: aiming with a crosshair at short range, with the room
server confirming every catch so clients cannot simply claim them.

## ADDED Requirements

### Requirement: Catch attempt by crosshair
During the seeking phase, the seeker SHALL be able to attempt a catch by clicking (desktop) or
pressing the "Catch" button (touch). The client casts a ray from the seeker's eye point, the
same point the server uses (position plus the eye height for the current posture), through the crosshair up to 4 m and sends the id of the first hider hit, or a miss.

#### Scenario: Hider under the crosshair
- **WHEN** the seeker clicks while a hider 3 m away is under the crosshair with nothing in between
- **THEN** the client sends a catch attempt naming that hider

#### Scenario: Hider too far
- **WHEN** the nearest hider under the crosshair is 6 m away
- **THEN** the client treats the attempt as a miss

### Requirement: Server validation of catches
The server SHALL accept a catch only in the seeking phase, from the seeker, of a hider in play
(connected or in grace). The distance from the seeker's eye point to the target's body must be
at most 4 m plus 0.75 m tolerance, and the line from that eye point to the target's head or
body center must not be blocked by the map.

#### Scenario: Valid catch
- **WHEN** the seeker sends a catch for a hider 3.5 m away in clear line of sight
- **THEN** the server marks the hider as caught and announces the catch to all players

#### Scenario: Catch through a wall
- **WHEN** the seeker sends a catch for a hider 2 m away behind a wall
- **THEN** the server rejects the catch and the hider stays in play

#### Scenario: Crouching seeker
- **WHEN** the seeker is crouching and catches a hider visible under a table
- **THEN** both the client ray and the server check start from the crouched eye height, and the catch is accepted

#### Scenario: Disconnected hider
- **WHEN** the seeker catches a hider who is in their grace period, at that hider's last accepted position
- **THEN** the server accepts the catch

#### Scenario: Catch from a non-seeker
- **WHEN** a hider sends a catch attempt
- **THEN** the server ignores it

### Requirement: Miss cooldown
After a miss or a rejected catch, the seeker SHALL NOT be able to attempt another catch for 1.5
seconds. The server SHALL enforce the cooldown, and the client SHALL show it on the crosshair or
the button.

#### Scenario: Spam clicking
- **WHEN** the seeker misses and clicks again 0.5 seconds later
- **THEN** the server rejects the second attempt without checking it
- **AND** the client shows the cooldown as still active

### Requirement: Catch feedback
When a catch is accepted, all players SHALL see it: the caught hider's avatar plays a short
"poof" effect and disappears for the living, a message names who was caught, and the HUD
counter of remaining hiders decreases.

#### Scenario: Catch announced
- **WHEN** the server accepts a catch of player "Masha"
- **THEN** every client shows a message that Masha was caught and updates the remaining count
- **AND** Masha's client switches to ghost mode
