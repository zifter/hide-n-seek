## ADDED Requirements

### Requirement: Character identity across views
Both levels of detail SHALL show the ginger cat with the striped blue nightcap and the net, and the grey mouse with the scarf and the backpack, from every side, with the player's colour in sight by day and in the evening. The cat SHALL wear its player's colour as a scarf that stands out from its fur in every colour of the palette.

#### Scenario: Pursuit
- **WHEN** a mouse turns into a cat in a chase
- **THEN** its scarf keeps the player's colour, and what the player sees of its own paw and net matches the cat that others see

#### Scenario: Mouse seen from behind
- **WHEN** a mouse runs away
- **THEN** its scarf and backpack show the player's colour, and its ears, tail and scarf follow its movement

### Requirement: The net is where it catches
The hoop SHALL be drawn as wide as it catches. In the cat's own view a swing SHALL bring it down in the middle of the view. Others SHALL see it land on the floor straight ahead of the cat, within its reach and not into the floor, whether the cat stands, walks or runs. In an evening round the lantern on the net SHALL hang straight down.

#### Scenario: A running cat swings
- **WHEN** another cat swings its net while it runs
- **THEN** the hoop lies flat on the floor in front of it, over a mouse that this swing can catch

### Requirement: See-through characters
A ghost SHALL let the room show through it, without its own far side showing, and its colour SHALL still tell who it is. A mouse that has just turned into a cat SHALL blink while it cannot catch, except for players who reduce motion.

#### Scenario: A ghost before a wall
- **WHEN** a ghost floats between another ghost and a wall
- **THEN** the wall shows through its body and its scarf is still of its colour

### Requirement: Cost of a character
A visible character SHALL need no more than two draw calls, and one in each shadow map. It SHALL have at most 18 thousand triangles near by and 6 thousand from the distance at which its lighter model takes over: at most 8 m on High, 5 m on Medium and 2 m on Low.

#### Scenario: Six players on Low
- **WHEN** six players stand 3 m away on Low
- **THEN** each is drawn with its lighter model and keeps its role, its colour and its movement
