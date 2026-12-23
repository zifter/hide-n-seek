## ADDED Requirements

### Requirement: Room light
The scene SHALL be lit by image-based light from a room environment, a key light that reaches every
room, and sunlight that enters only through the map's windows. If the environment cannot be loaded, the
room SHALL still be lit.

#### Scenario: Sun in the kitchen
- **WHEN** a player looks at the kitchen floor below the window
- **THEN** the sunlight falls on it in the shape of the window panes and nowhere behind a wall

#### Scenario: Environment missing
- **WHEN** the environment file fails to download
- **THEN** the game starts and every room is lit

### Requirement: Stable shadows
Shadow edges of things that stand still SHALL NOT move or flicker when players move.

#### Scenario: Mouse running past a table
- **WHEN** a mouse runs across the room
- **THEN** the shadow edge of the table stays where it is

### Requirement: Fair brightness
Light intensity, exposure and colour grading SHALL be the same on every graphics level, and no level
SHALL make a hiding place clearly darker than another level does.

#### Scenario: Two levels side by side
- **WHEN** a mouse under the kitchen table is seen from the same spot on the lowest and the highest level
- **THEN** it is about equally bright and equally easy to see on both

### Requirement: Shade in closed places
Corners and the space under and between furniture SHALL be softly darker than open floor, for the map
and for characters in them, on every graphics level. Characters there SHALL stay easy to see.

#### Scenario: Mouse under the coffee table
- **WHEN** a mouse sits under the coffee table
- **THEN** the floor and the mouse are a little darker than outside and its player colour is still clear

### Requirement: Graphics levels
The game SHALL offer Auto, Low, Medium and High graphics and SHALL default to Auto. Auto SHALL start at a
level that suits the device and SHALL lower it while frames stay slow, aiming for 60 fps and for no less
than 30 fps. It SHALL NOT raise the level again during a session unless the player chooses Auto again or
lowering it did not help.

#### Scenario: Slow phone
- **WHEN** a phone on Auto draws frames slower than about 50 fps for several seconds
- **THEN** the graphics step down one level without interrupting the round

#### Scenario: Player's choice
- **WHEN** a player chooses High
- **THEN** the game stays on High however fast the frames are

### Requirement: Baked room light
An asset MAY have a baked lightmap. It SHALL change only the soft light of the room, while shadows and
sunlight stay dynamic. An asset without a lightmap, or whose lightmap fails to load, SHALL still be drawn.

#### Scenario: Lightmap missing
- **WHEN** a lightmap file fails to download
- **THEN** the room appears without it and the round goes on

### Requirement: Dust in the window light
Dust MAY float in the sunlight by the windows. It SHALL NOT hide players, and SHALL be off when the
player reduces motion.

#### Scenario: Reduced motion
- **WHEN** a player turns on reduced motion
- **THEN** the dust disappears at once

### Requirement: First screen
While the room loads, the first screen SHALL show a still picture of it instead of an empty background,
and the live room SHALL fade in when it is complete. The picture SHALL NOT cover a round.

#### Scenario: Slow first visit
- **WHEN** somebody opens the game for the first time on a slow connection
- **THEN** the menu stands over the picture of the room until the live room replaces it

#### Scenario: Round before the room is complete
- **WHEN** a round begins while models are still loading
- **THEN** the picture is gone and the live scene shows

### Requirement: Menu before the room
The menu SHALL appear and work as soon as the interface code is loaded, whatever the state of the engine,
the room and the server's answer about bots. A practice round SHALL begin only when the room is complete
or has taken 30 seconds, and SHALL show the progress until then.

#### Scenario: First visit after a deploy
- **WHEN** the engine and the models are still downloading
- **THEN** the menu, the settings and the join form work over the picture of the room

#### Scenario: Practice before the room is complete
- **WHEN** a player presses Start while models are still loading
- **THEN** the button shows how much is loaded, and the round begins with its full hiding time afterwards

#### Scenario: Game code not loaded
- **WHEN** the game code fails to download and the player starts or joins a round
- **THEN** the player sees an error and can try again

### Requirement: Shared materials

Models that name the same shared material SHALL use one download and one copy of its textures. A model SHALL
NOT be drawn before the textures it shares have loaded or failed, and one that cannot get them SHALL be drawn
in its own plain colours.

#### Scenario: Two pieces of oak furniture

- **WHEN** two models in the room name the oak material
- **THEN** each oak texture is downloaded once and both models show it

#### Scenario: Texture missing

- **WHEN** a texture of a shared material cannot be downloaded
- **THEN** the models that name it appear in their plain colours and the rest of the room is unchanged

### Requirement: Draw calls in the house
The game SHALL draw only the rooms that can be seen from the camera, and SHALL NOT leave out anything that can
be seen. A view of the house on Low SHALL stay within 150 draw calls, shadows included, and 250 thousand triangles in the
picture, also with 6 players on the screen.

#### Scenario: Boiler room
- **WHEN** a player stands in the boiler room of the largest cellar variant and looks around
- **THEN** the closed rooms above are not drawn and the view needs at most 150 draw calls

#### Scenario: Through a doorway
- **WHEN** a player walks up to a doorway
- **THEN** the next room is there from the first moment any of it can be seen

### Requirement: Light of each area
Each area of the house SHALL have the light of the level plan. Sunlight SHALL NOT pass through floors, and light SHALL NOT
change through a wall. A player SHALL be easy to tell from the background in every area.

#### Scenario: Cellar and boiler room
- **WHEN** a player goes from the boiler room to the cellar
- **THEN** the light changes from the glow of the stove to cold blue, with no sunlight in either

#### Scenario: Someone upstairs
- **WHEN** a cat walks on the storey above a mouse
- **THEN** the mouse sees no shadow of the cat on its own floor or walls

### Requirement: Size of the models
A production build SHALL serve the models compressed. A browser that cannot unpack them, or does not get the compressed
file, SHALL load the plain model.

#### Scenario: Older browser
- **WHEN** a browser without stream decompression opens the game
- **THEN** it shows the same rooms from the plain files
