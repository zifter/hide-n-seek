## MODIFIED Requirements

### Requirement: Ghost pranks on map objects
During the hiding and seeking phases, a ghost SHALL be able to prank an interactive object within 2 m: a light prop wobbles or
falls, or, in an evening round, the lamps of a lit room dim once, softly, and come back. Lamps SHALL NOT flicker or flash. The
server picks the target at random among those in range, so a ghost can only hint at an area. A prop falls only where nothing is
in its way and what it stands on also holds it lying; elsewhere it wobbles. Everyone who may see the object sees the motion. No
sound in the MVP.

#### Scenario: Ghost knocks over a jar
- **WHEN** a ghost next to a kitchen shelf with a jar, a mug and a book uses the prank control
- **THEN** one of the three, chosen by the server, wobbles or falls with a short scripted animation, and the seeker and hiders see it
- **AND** the ghost stays invisible

#### Scenario: Ghost rattles a door
- **WHEN** only a nailed-up door or an open doorway is within 2 m of a ghost
- **THEN** it is not a possible target, because no door of the house can move

#### Scenario: Ghost pranks a lamp
- **WHEN** a ghost pranks the lamp of a lit room in an evening round
- **THEN** the light of that room goes down once and comes back within 2 seconds, without a flash

#### Scenario: Lamps by day and in the dark
- **WHEN** only a lamp is within 2 m of a ghost, by day or in a room that is dark
- **THEN** the lamp is not a possible target

#### Scenario: Nothing interactive nearby
- **WHEN** no interactive object is within 2 m of the ghost
- **THEN** the prank control is disabled and a forced request is ignored by the server

### Requirement: Prank limits
The server SHALL decide every prank. Each ghost SHALL wait 10 seconds between pranks, the whole room SHALL allow at most one
prank every 3 seconds, and an object that moves or lies on its side cannot be pranked again until it stands still. Pranks act
only on interactive map objects (and, with the room economy, armed mousetraps), never on players or disguised hiders. Nothing
anybody is sent or shown because of a prank SHALL tell a disguised hider from a real object, nor name the ghost to anyone else.

#### Scenario: Prank spam
- **WHEN** a ghost pranks a lamp and tries another prank 4 seconds later
- **THEN** the server rejects the second prank and the client shows the remaining cooldown

#### Scenario: Eight ghosts at once
- **WHEN** 8 ghosts send pranks within the same second
- **THEN** the server accepts one, rejects the rest with the room cooldown, and those ghosts keep their own cooldown unused

#### Scenario: Prank a disguised hider
- **WHEN** a ghost aims the prank at a hider disguised as a mug
- **THEN** the disguised hider is not affected, because disguised hiders are not interactive objects
- **AND** the seeker is sent nothing about it

### Requirement: Object states are shared
Fallen props SHALL stand back up 20 seconds after falling. All clients SHALL see the same object states, including players who
join or reconnect, and every object resets at round start. In a dark room the seeker SHALL be sent the state of an object only
once it is within the reach of the lantern, as for mice (spec lights-out).

#### Scenario: Reconnect after a prank
- **WHEN** a hider reconnects 5 seconds after a ghost knocked over a book
- **THEN** the hider sees the book lying on its side

#### Scenario: New round
- **WHEN** a new round starts
- **THEN** every interactive object is back in its original state

#### Scenario: Prank in the dark
- **WHEN** a ghost knocks over a jar in a dark room 6 m from the seeker
- **THEN** the seeker's client is sent nothing
- **AND** it is sent the lying jar when the seeker comes within the lantern's reach before the jar stands up
