# Spec Delta

## Purpose

Keeps caught players and late joiners engaged as free-flying spectators until the next round,
without letting them affect or reveal the game.

## ADDED Requirements

### Requirement: Caught hiders become ghosts
When a hider is caught, that player SHALL become a ghost for the rest of the round. Late
joiners are not ghosts: they get the restricted spectator view until the next round.

#### Scenario: Hider is caught
- **WHEN** the server accepts a catch of a hider
- **THEN** that player becomes a ghost and starts at the place where they were caught

### Requirement: Ghost movement
Ghosts SHALL fly freely in three dimensions, including straight up and down, pass through map
geometry, and stay inside the map bounds. Ghost movement is not checked against the walking
speed limit, but ghosts have their own maximum flying speed.

#### Scenario: Ghost flies through a wall
- **WHEN** a ghost moves into a wall
- **THEN** the ghost passes through it

#### Scenario: Ghost flies up to the attic
- **WHEN** a ghost holds the "up" control
- **THEN** the ghost rises through the ceiling into the attic

#### Scenario: Ghost leaves the map
- **WHEN** a ghost flies toward the map bounds
- **THEN** the ghost stops at the bounds

### Requirement: Ghosts see everyone
Ghosts SHALL see all players, including the seeker, all hiders and other ghosts, with each
player's name shown above the avatar. Other ghosts are drawn semi-transparent.

#### Scenario: Ghost looks at a hidden player
- **WHEN** a ghost looks toward a hider hidden behind furniture
- **THEN** the ghost sees that hider's name label through the geometry

### Requirement: Ghosts cannot affect the round
Ghosts SHALL be invisible to the seeker and to hiders still in play, SHALL NOT block movement
or catch rays, and SHALL NOT be able to catch anyone.

#### Scenario: Ghost in front of the seeker
- **WHEN** a ghost floats between the seeker and a hider and the seeker tries a catch
- **THEN** the catch ray ignores the ghost and the server validates only the hider

#### Scenario: Ghost tries to catch
- **WHEN** a ghost client sends a catch attempt
- **THEN** the server ignores it
