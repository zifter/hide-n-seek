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

### Requirement: Ghosts cannot catch, block or reveal
Ghosts SHALL be invisible to the seeker and to hiders in play, SHALL NOT block movement or the
net, SHALL NOT catch anyone, and SHALL NOT mark, outline or point at players. Their only effect on
the world is the object pranks below.

#### Scenario: Ghost in front of the seeker
- **WHEN** a ghost floats between the seeker and a hider and the seeker swings the net
- **THEN** the net passes through the ghost and the server checks only the hider

#### Scenario: Ghost tries to catch
- **WHEN** a ghost client sends a swing
- **THEN** the server ignores it

### Requirement: Ghost pranks on map objects
During the hiding and seeking phases, a ghost SHALL be able to prank the nearest interactive
object within 2 m in front of them: a light prop wobbles or falls over, a door swings open and
back, or a lamp flickers. Everyone who can see that object sees the motion. The MVP has no sound.

#### Scenario: Ghost knocks over a jar
- **WHEN** a ghost next to a jar on a kitchen shelf uses the prank control
- **THEN** the jar falls over with a short scripted animation, and the seeker and hiders see it fall
- **AND** the ghost stays invisible

#### Scenario: Ghost rattles a door
- **WHEN** a ghost pranks a door
- **THEN** the door swings partly open and back, and it never blocks movement or the net

#### Scenario: Nothing interactive nearby
- **WHEN** no interactive object is within 2 m in front of the ghost
- **THEN** the prank control is disabled and a forced request is ignored by the server

### Requirement: Prank limits
The server SHALL decide every prank. Each ghost SHALL wait 10 seconds between pranks, and an object
that is still moving cannot be pranked again. Pranks act only on interactive map objects, never on
players or disguised hiders.

#### Scenario: Prank spam
- **WHEN** a ghost pranks a lamp and tries another prank 4 seconds later
- **THEN** the server rejects the second prank and the client shows the remaining cooldown

#### Scenario: Prank a disguised hider
- **WHEN** a ghost aims the prank at a hider disguised as a mug
- **THEN** the disguised hider is not affected, because disguised hiders are not interactive objects

### Requirement: Object states are shared
Fallen props SHALL stand back up 20 seconds after falling. All clients SHALL see the same object
states, including players who join or reconnect, and every object resets at round start.

#### Scenario: Reconnect after a prank
- **WHEN** a hider reconnects 5 seconds after a ghost knocked over a book
- **THEN** the hider sees the book lying on its side

#### Scenario: New round
- **WHEN** a new round starts
- **THEN** every interactive object is back in its original state
