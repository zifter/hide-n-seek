# Spec Delta: level-mechanisms

## Purpose

Moving and triggered parts of a level: lifts, dumbwaiters, conveyors, see-saws, trapdoors,
chutes, turntables and swinging platforms. Covers how they move, who can use them, and the
fairness rules that keep hide-and-seek winnable on them.

## ADDED Requirements

### Requirement: Shared mechanism timing
Every mechanism SHALL be in the same position for every player at the same server time. A
scheduled mechanism SHALL follow a fixed cycle from the round start, and a triggered mechanism
SHALL move only when the server accepts its trigger. A player who joins or reconnects SHALL see
every mechanism where the others see it.

#### Scenario: Two players watch the turntable
- **WHEN** two players on different devices watch the turntable during a round
- **THEN** both see the bridge aligned with the same exit at the same moment

#### Scenario: Reconnect while the lift is upstairs
- **WHEN** a hider reconnects while the lift is at the upper stop
- **THEN** the hider sees the lift at the upper stop

### Requirement: Warning before motion
A mechanism SHALL warn before it moves: a lamp on it lights, and it shakes, for at least 0.6
seconds before any motion. A lift SHALL close its doors 1 second before it moves.

#### Scenario: The trapdoor under the cat
- **WHEN** a mouse pulls the trapdoor lever while the cat stands on the trapdoor
- **THEN** the trapdoor lamp lights and the door shakes for 0.6 seconds before it opens, so the cat can step off

### Requirement: Riding mechanisms
A player standing on a moving mechanism SHALL move with it, and SHALL keep control of their own
movement relative to it. A conveyor SHALL add its belt speed to the movement of anyone standing on
it. Riding SHALL never turn the player's camera. A mechanism SHALL never push a player into a wall
or the floor, and a lift shaft SHALL be closed at every floor where the cage is not.

#### Scenario: Riding the lift
- **WHEN** a mouse stands still in the lift as it goes from the cellar to the ground floor
- **THEN** the mouse arrives on the ground floor with the cage and steps out

#### Scenario: Walking against the conveyor
- **WHEN** a carrier walks east on the westbound conveyor
- **THEN** the carrier moves east at the carry speed minus the belt speed

#### Scenario: Turntable and camera
- **WHEN** a player stands on the turntable bridge while it turns 90 degrees
- **THEN** the player is carried round, and their camera keeps its direction

### Requirement: Who can use each mechanism
The level SHALL state, for each mechanism, which bodies can use it. Mouse-sized mechanisms (the
dumbwaiter, the mail chute, the hoist crate) SHALL not take the cat. Disguised hiders SHALL not use
the dumbwaiter, the chute or the hoist. Ghosts SHALL pass through every mechanism and never ride
one.

#### Scenario: The cat at the dumbwaiter
- **WHEN** the cat tries to enter the dumbwaiter
- **THEN** the cat is blocked, and the mouse inside rides away

#### Scenario: A carrier in the lift
- **WHEN** a hider carrying cheese rides the lift
- **THEN** the hider keeps the cheese and arrives at the stop

### Requirement: No permanent safety on mechanisms
Every place a hider can reach on or by a mechanism SHALL be catchable by the seeker in at least
one position of every cycle, and a mechanism SHALL keep a rider out of the seeker's reach for no
more than 4 seconds at a time. Every place reached by a mechanism SHALL also have a way out that
does not need the mechanism.

#### Scenario: Hiding on the turntable bridge
- **WHEN** a hider waits on the turntable bridge
- **THEN** the bridge aligns with a walkway within one cycle, and the seeker can net the hider from there

#### Scenario: Stranded on the canopy beam
- **WHEN** a mouse reached the canopy beam by the see-saw and the see-saw has tipped back
- **THEN** the mouse can still drop down to the platform

### Requirement: Mechanisms in the level check
The level check SHALL validate every mechanism at each of its key positions, with the same rules
as the static level: reachability for each body, catchability, clearance, and two ways out of
every landing zone. It SHALL also check that the moving parts of two mechanisms never come
within 2 m of each other and that there is 0.6 m of clearance round every sideways-moving part.

#### Scenario: A hide spot only safe while the lift is away
- **WHEN** a level places a hide spot that the seeker can reach only while the lift is at a stop it never dwells at
- **THEN** the level check fails and names the spot and the mechanism

### Requirement: Trapdoor and levers
A lever SHALL be used with the action control by any walker within reach. A trapdoor SHALL stay
open for 3 seconds and then lock for 25 seconds. A fall through it SHALL not stun, and a carrier
SHALL keep the cheese.

#### Scenario: Lever on cooldown
- **WHEN** a mouse pulls the lever 10 seconds after the trapdoor closed
- **THEN** nothing happens, and the lever shows that it is locked

### Requirement: Bots use mechanisms
Bots SHALL ride mechanisms and use levers and call plates by the same rules as players, and SHALL
wait for a mechanism to arrive rather than walk into an empty shaft or gap.

#### Scenario: A bot takes the lift
- **WHEN** a mouse bot's shortest way to a hide spot goes by the lift and the cage is upstairs
- **THEN** the bot calls the lift, waits at the gate, rides it and steps out at its stop
