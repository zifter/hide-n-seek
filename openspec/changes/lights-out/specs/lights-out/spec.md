## ADDED Requirements

### Requirement: Evening rounds
On maps with light cords, a part of the rounds SHALL be played in the evening: the first round of a room by day, then every
second one in the evening. The light of a round SHALL be known to clients as early as its map. Rounds by day SHALL have no
cords, no fuse box and no dark rooms.

#### Scenario: The second round
- **WHEN** the first round of a room in the house ends
- **THEN** the next round is announced as an evening round together with its map

#### Scenario: A round by day
- **WHEN** a mouse stands at the place of a cord in a round by day
- **THEN** there is no cord, and the use control does nothing there

### Requirement: Light cords
In an evening round every open room SHALL have one light cord that a mouse and a cat reach from the floor. During seeking a
mouse in its own shape with free paws SHALL be able to pull it: the light in that room goes out. It SHALL come back by itself
after its time (20 s to begin with). A cord SHALL do nothing for a while after its light came back (15 s to begin with). The
room server decides whether a pull counts.

#### Scenario: A mouse pulls the cord
- **WHEN** a mouse next to the cord of a lit room presses the use control
- **THEN** that room is dark for everybody, and the other rooms stay lit

#### Scenario: The light comes back
- **WHEN** a room has been dark for its time and nobody touched the cord
- **THEN** its light is on again

#### Scenario: Pulling again at once
- **WHEN** a mouse pulls a cord whose light has just come back
- **THEN** nothing happens until the cord has rested

#### Scenario: An object or full paws
- **WHEN** a disguised mouse, or one with cheese, presses the use control at a cord
- **THEN** the light stays on

### Requirement: The cat switches the light on
The cat SHALL be able to switch the light of a dark room on again at the cord that put it out. It SHALL NOT be able to
switch a light off.

#### Scenario: Cat at the cord
- **WHEN** the cat presses the use control next to the cord of a dark room
- **THEN** the light in that room is on again, and the cat does not swing its net

#### Scenario: Cat at a lit room's cord
- **WHEN** the cat presses the use control next to the cord of a lit room
- **THEN** the light stays on

### Requirement: The click is heard
Pulling a cord SHALL make a click at the cord that is heard in the whole house, quieter with distance, so that the cat can
tell where it was. A line on the screen SHALL name the room whose light went out or on by a cord, for those who play
without sound.

#### Scenario: Cat two rooms away
- **WHEN** a mouse pulls a cord two rooms away from the cat
- **THEN** the cat's player hears the click from that side

### Requirement: Fuse box
In an evening round one fuse box SHALL stand in one of the open rooms. Once per round a mouse in its own shape with free paws
SHALL be able to put out the light in all rooms with it, for a time (15 s to begin with). Meanwhile no cord does anything.
The lever SHALL be heard in the whole house, and a line on the screen SHALL say what happened.

#### Scenario: The whole house
- **WHEN** a mouse uses the fuse box
- **THEN** every open room is dark, and all of them are lit again after its time, except those whose cord still keeps them dark

#### Scenario: A second time
- **WHEN** a mouse uses the fuse box again in the same round
- **THEN** nothing happens

### Requirement: Seeing in the dark
In a dark room the cat SHALL see only what is near, by its lantern, and mice SHALL see somewhat farther, with little colour.
Objects that a mouse can turn into SHALL be no better visible to the cat there than a disguised mouse at the same place.
Walls and shapes near the player SHALL stay readable on phones and for people who see poorly. Light SHALL change by a fade,
never with a flash or a flicker, and with reduced motion nothing in it moves.

#### Scenario: Cat enters a dark room
- **WHEN** the cat walks into a dark room
- **THEN** its lantern lights up, and it can make out walls and furniture around it and mice within the lantern's reach

#### Scenario: Walking up to a mug in the dark
- **WHEN** the cat walks up to a real mug and to a disguised mouse in a dark room
- **THEN** both come into view at the same distance and in the same way

#### Scenario: Turning up the screen
- **WHEN** a cat player raises the brightness while a mouse sits at the far end of a dark room
- **THEN** there is nothing to see, because the client does not know of the mouse

### Requirement: The look of an evening round
In an evening round it SHALL be dusk outside the windows and the lamps SHALL light the rooms. When a light goes out, the room
SHALL darken softly within half a second, without a flash. Walls and things in a dark room SHALL stay readable. A round by day
SHALL look as before.

#### Scenario: The light in the living room goes out
- **WHEN** a mouse pulls the cord in the living room and the hall is lit
- **THEN** the living room turns dark and blue within half a second, and warm light falls in through its door but not through its walls

### Requirement: The cat's lantern
A lantern on the cat's net SHALL light up in a dark room and close to one, for everybody to see. Mice, and objects a mouse can
turn into, SHALL fade out alike for the cat where the server stops sending mice.

#### Scenario: The cat in a dark room
- **WHEN** the cat stands in a dark room with a mouse three metres in front of it
- **THEN** its lantern is lit, everybody can see that, and the cat can make out the mouse

#### Scenario: A mug far away in the dark
- **WHEN** a real mug stands five metres from the cat in a dark room
- **THEN** the cat does not see it, and it fades in as the cat comes close, like a mouse that is a mug
