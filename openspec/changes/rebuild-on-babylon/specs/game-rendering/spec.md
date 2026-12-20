## ADDED Requirements

### Requirement: Babylon.js client
The game client SHALL render with Babylon.js. Movement, collision and line of sight SHALL come from
the shared game code that the room server also runs, not from a client physics engine.

#### Scenario: Same wall on both sides
- **WHEN** a wall stops a player in the client
- **THEN** the same wall stops the same move in the server's checks and for bots

### Requirement: Lights and shadows from Babylon.js
The scene SHALL be lit by Babylon.js lights, and characters and large furniture SHALL cast real-time
shadows from a Babylon.js shadow generator onto the map. The game SHALL NOT use painted, blob or
otherwise faked shadows.

#### Scenario: Shadow under a running mouse
- **WHEN** a mouse runs across the kitchen floor
- **THEN** its shadow moves with it on the floor and on furniture it passes

### Requirement: Interface over the 3D view
The interface SHALL be HTML and CSS above the 3D canvas, in the UI v3 style of the `game-ui` spec,
including the touch controls.

#### Scenario: Text on a phone
- **WHEN** a player opens the lobby on a phone
- **THEN** the lobby text is crisp at the phone's pixel density and follows the UI v3 tokens and fonts

### Requirement: Phone frame rate and quality
The game SHALL offer a High and a Low graphics setting and SHALL default to Low on phones. On Low, a
round on the first map with 6 players SHALL hold 30 fps on a Galaxy A52-class Android and an
iPhone 11.

#### Scenario: Phone default
- **WHEN** a player opens the game on a phone for the first time
- **THEN** the setting is Low and the round runs at 30 fps or more
