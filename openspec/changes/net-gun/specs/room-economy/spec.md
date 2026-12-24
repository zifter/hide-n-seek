## ADDED Requirements

### Requirement: Net gun
The shop SHALL sell the seeker a net gun: 6 coins, 1 per round, 2 shots, at least 1 second apart. A shot sends a net straight where
the seeker looks, at 10 m/s, up to 8 m or to the first solid thing in its way. Every player SHALL see it fly. The first
hider in play whose body, or whose object's body, the net touches in the size it is drawn, up to 0.35 m in radius,
SHALL be held in place for 3 seconds, and a disguise ends. The hider is not caught by it.

#### Scenario: Hit
- **WHEN** the seeker shoots at a hider that stands still 5 m away in the open
- **THEN** half a second later the hider is under the net and cannot move for 3 seconds
- **AND** it is caught only if the seeker swings the hand net at it

#### Scenario: Dodged
- **WHEN** a hider steps 0.8 m aside while the net is on its way
- **THEN** the net flies past it

#### Scenario: Right out of the gun
- **WHEN** a net has flown for less than 160 ms
- **THEN** it is still opening, from 0.1 m in radius on, and catches no more than it shows

#### Scenario: Behind a wall
- **WHEN** a hider is behind a wall or furniture, seen from the net
- **THEN** the net does not reach it

#### Scenario: In disguise
- **WHEN** the net reaches a hider that looks like an object
- **THEN** it is a mouse again and is held

#### Scenario: Just freed from the cage
- **WHEN** a net touches a hider that came out of the cage less than 2 seconds ago
- **THEN** it flies past it

#### Scenario: A net and the cage at the same moment
- **WHEN** a net reaches a hider that is opening the cage before the 4 seconds are over
- **THEN** the opening stops and the cage stays shut

#### Scenario: Not known yet whom the net reached first
- **WHEN** the 4 seconds of an opening are over, a net has touched the opener before that, and the place of another hider at that
  moment has not arrived yet
- **THEN** the cage opens or stays shut as soon as it is known whom the net has reached first, at most 150 ms later, and what the
  opener does in between changes nothing

#### Scenario: Running across
- **WHEN** a hider runs through the path of the net between two of its updates
- **THEN** it is held if its way and the net's way came within reach at the same moment, for 3 seconds from that moment

#### Scenario: Down onto a mousetrap
- **WHEN** a net brings a hider down onto an armed mousetrap
- **THEN** the trap snaps at once, and the hider is free when the longer of the two holds ends

#### Scenario: Two hiders side by side
- **WHEN** the net reaches two hiders
- **THEN** only the first one is held, and a second net does not take a hider that is under a net already

#### Scenario: The round ends
- **WHEN** the round ends while a net is in the air
- **THEN** it holds nobody

### Requirement: A net tells no secrets
The server SHALL tell everybody the same way of a net until its end, also when it has caught a hider. That it has, and whom it
holds, SHALL be told only to hiders, ghosts and a seeker from whom the dark does not hide that hider.

#### Scenario: Hit in the dark
- **WHEN** the net reaches a hider in a dark room beyond the seeker's lantern
- **THEN** the seeker's client is sent the same as after a miss

#### Scenario: Late joiner
- **WHEN** a restricted spectator watches a net that catches a hider
- **THEN** their client is sent the same as after a miss
