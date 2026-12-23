## ADDED Requirements

### Requirement: The cat calls an echo
During seeking the seeker SHALL be able to call an echo without coins, and again after its rest (30 s to begin with). The room
server decides whether a call counts. The first call of a round SHALL be possible only some time after seeking has begun (30 s to
begin with). In any other phase, and for any other role, a call SHALL do nothing.

#### Scenario: First call
- **WHEN** seeking has lasted 30 s and the seeker presses the echo control
- **THEN** a wave begins where the seeker stands, and its control shows the seconds until the next one

#### Scenario: The search has just begun
- **WHEN** seeking begins
- **THEN** the seeker's control shows the seconds until the first echo, and a call before that does nothing

#### Scenario: Called too soon
- **WHEN** the seeker asks for an echo 10 s after its last one
- **THEN** there is no wave, and the seeker is told when it may call again

#### Scenario: A mouse asks for it
- **WHEN** a hider's client sends the echo message
- **THEN** nothing happens

### Requirement: The wave spreads through the house
The wave SHALL spread evenly from the seeker to its radius (10 m to begin with), through walls and floors. Every player SHALL see it
run and hear it, louder the closer it began. With reduced motion a soft glow SHALL take the place of the moving wave.

#### Scenario: A mouse on the next floor
- **WHEN** the seeker calls and a hider sits 5 m away on the floor above
- **THEN** the wave reaches the hider about half a second later

#### Scenario: Out of reach
- **WHEN** a hider is 11 m away from where the wave began
- **THEN** the hider hears the call, and the seeker is shown nothing of it

### Requirement: The seeker sees whom the wave reached
Every hider in play that the wave reaches SHALL be shown to the seeker for 1 s from that moment, through walls, at the place where
it was reached. A hider in its own shape shows as a figure. A disguised hider SHALL show only as a blurred spot about 2 m wide,
whose middle is moved at random and inside which the hider is. It SHALL be the same in dark rooms.

#### Scenario: A mouse behind a wall
- **WHEN** the wave reaches a hider in its own shape behind a wall
- **THEN** the seeker sees its figure for 1 s, where the wave reached it, also when it runs on

#### Scenario: A mouse in disguise
- **WHEN** the wave reaches a hider disguised as a mug among other objects
- **THEN** the seeker sees a blurred spot over that area and no sign of which object is the hider

#### Scenario: Nobody there
- **WHEN** the wave is over and has reached no hider
- **THEN** the seeker is told that the echo found nobody

### Requirement: Mice notice the wave
A hider SHALL hear and see it when the wave goes over it, and SHALL be told whether it was shown as itself or as a blurred spot.

#### Scenario: Time to run
- **WHEN** the wave has gone over a hider in its own shape
- **THEN** it is told that the echo showed it, and it can run before the seeker is there

### Requirement: The popper stays exact
A popper SHALL show disguised hiders in its range at their exact places, unlike the echo.

#### Scenario: Popper beside a disguised mouse
- **WHEN** a popper pops 2 m from a disguised hider in a lit room
- **THEN** the seeker sees that hider at its exact place for 1 s
