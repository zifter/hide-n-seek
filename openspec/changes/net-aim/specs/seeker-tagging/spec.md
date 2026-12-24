## MODIFIED Requirements

### Requirement: Net swing
During the seeking phase, the seeker SHALL be able to swing a net with the left mouse button
or E (desktop) or the large net button (touch). Pressing starts a swing at once: a short wind-up
(about 0.15 s, tunable), then a swing animation (about 0.25 s). The hoop comes down at the end of the
wind-up in the middle of the seeker's view, and that is where the server resolves the swing: by the look
of the seeker at that moment, not at the press.

#### Scenario: Seeker swings
- **WHEN** the seeker presses the net button during the seeking phase
- **THEN** the seeker's client sends a swing start to the server immediately and plays the wind-up and swing animation
- **AND** when the hoop is down it tells the server where the seeker looks

#### Scenario: The look is heard late
- **WHEN** the server has not heard where the hoop came down 150 ms after the end of the wind-up
- **THEN** it resolves the swing by the look at the press

#### Scenario: Following with the net
- **WHEN** the seeker presses the button beside a hider and has it in the middle of the view when the hoop is down
- **THEN** the hider is caught

#### Scenario: Holding the button
- **WHEN** the seeker holds the net button down
- **THEN** only one swing happens until the button is released and pressed again

### Requirement: Swing start is visible before it resolves
The server SHALL broadcast every swing start, before resolving it, to every player allowed to
see the seeker. Clients SHALL play the wind-up as soon as the start arrives, without the usual
interpolation delay. A hider that gets out of the way during the wind-up SHALL not be caught, as far as the seeker
had that on its screen when the hoop came down.

#### Scenario: Hider dodges during the wind-up
- **WHEN** a hider next to the seeker sees the wind-up start and is out of the way of the hoop on the seeker's screen before it is down
- **THEN** the hider is not caught

#### Scenario: Swing without a start
- **WHEN** a modified client sends a swing resolution without a swing start, or asks to resolve before the wind-up has passed
- **THEN** the server ignores the request and only resolves swings it scheduled itself

### Requirement: Swept volume
A swing SHALL catch every hider in play whose body (or disguise object) the hoop passes over: the hoop goes from the
seeker's eye along the look, up and down included, 1.6 m far, and has the radius it is drawn with (0.17 m). Nothing else
SHALL count: neither how near the hider stands nor that it is in view. The net of the net gun SHALL catch by the same
rule, with its own size and way.

#### Scenario: Hider right in front
- **WHEN** a hider sits 1.2 m in front of the seeker, who looks at it, and the seeker swings
- **THEN** the hider is caught

#### Scenario: A little beside
- **WHEN** the middle of the view passes the hider's body by less than the radius of the hoop
- **THEN** the hider is caught

#### Scenario: At the edge of the view
- **WHEN** a hider sits 1.2 m away and the seeker looks 24° past it
- **THEN** the hider is not caught

#### Scenario: Over its head
- **WHEN** a hider sits on the floor right in front of the seeker, who looks straight ahead
- **THEN** the hider is not caught

#### Scenario: Hider behind the seeker
- **WHEN** a hider sits right behind or beside the seeker, however near
- **THEN** the hider is not caught

#### Scenario: Hider on furniture
- **WHEN** a hider sits on a cupboard 1.2 m high and 1.2 m away and the seeker looks up at it
- **THEN** it is caught, and it is not when the seeker looks at the floor below it

#### Scenario: Disguised hider
- **WHEN** a hider looks like a book
- **THEN** the hoop has to pass over the book, and passing where the ears of a mouse would be catches nothing

#### Scenario: Hider too far
- **WHEN** a hider stands 3 m in front of the seeker and the seeker swings
- **THEN** the hider is not caught

#### Scenario: Two hiders in one swing
- **WHEN** two hiders sit so close together that the hoop passes over both
- **THEN** both hiders are caught by that swing

### Requirement: Server validation of swings
The server SHALL decide every swing, and accept one only in the seeking phase, from the seeker, outside the cooldown. It
SHALL catch only hiders in play (connected or in grace) that the hoop passes over where the seeker had them on its screen when
the hoop came down, by the snapshots it sent, at most 250 ms before it heard of the hoop, and from the seeker's place at that
moment. Nothing SHALL be added to the hoop for latency.

#### Scenario: Swing resolves after the round ended
- **WHEN** the seeker starts a swing 0.1 seconds before the seeking deadline and it resolves after the deadline
- **THEN** the server first ends the round as a timeout and the swing catches nobody

#### Scenario: Valid swing
- **WHEN** the hoop passes over a hider where the seeker had it on its screen
- **THEN** the server marks the hider as caught and announces the catch to all players

#### Scenario: Hider just outside the edge
- **WHEN** the hoop passes the hider's body 0.1 m beside its rim, or ends 0.2 m short of it
- **THEN** the hider is not caught, whatever the latency

#### Scenario: Running hider and 100 ms of delay
- **WHEN** a hider runs across the view, the way to the server and back takes 100 ms, and the hoop comes down on the hider on the seeker's screen
- **THEN** the hider is caught, although it has got on since

#### Scenario: The press is held up on its way
- **WHEN** the press of a running seeker arrives 120 ms late and the news of the hoop in time
- **THEN** the swing resolves one wind-up after the press arrived, by the seeker's place and the hiders on its screen when the hoop came down

#### Scenario: A made-up time
- **WHEN** a modified client says that it saw the hiders a second ago
- **THEN** the server takes their places 250 ms before it heard of the hoop

#### Scenario: Swing from a non-seeker
- **WHEN** a hider or ghost sends a swing
- **THEN** the server ignores it

#### Scenario: Disconnected hider
- **WHEN** the seeker swings at a hider who is in their grace period, at that hider's last accepted position
- **THEN** the server catches that hider as usual

### Requirement: Net does not pass through walls
A hider SHALL be caught only by a part of its body that the hoop passes over and that the seeker's eye has a clear line to,
not blocked by map geometry. A partly covered hider can be caught by the uncovered part.

#### Scenario: Hider behind a thin wall
- **WHEN** a hider is 1 m in front of the seeker on the other side of a wall
- **THEN** the hider is not caught

#### Scenario: Seeker pressed against a thin wall
- **WHEN** the seeker stands touching a thin wall and a hider is right behind that wall
- **THEN** the hider is not caught

#### Scenario: Hider half behind a chair leg
- **WHEN** a hider's left side is behind a chair leg and the hoop passes over the right side, which shows
- **THEN** the hider is caught

#### Scenario: Visible part outside the sweep
- **WHEN** the only visible part of a hider is beside the hoop and the parts under the hoop are behind a wall
- **THEN** the hider is not caught

#### Scenario: Hider under a table
- **WHEN** a hider sits under a table where the seeker sees it, within reach
- **THEN** it is caught, and it is not when the table top hides it

## ADDED Requirements

### Requirement: A miss shows where the net came down
The seeker's view SHALL show a small mark where the hoop will come down. The hoop SHALL come down there, in the size and at
the distance the server judges by. After a swing without a catch near it, a little dust SHALL rise where the hoop met the
floor or a piece of furniture, with a soft sound.

#### Scenario: Beside the hider
- **WHEN** the seeker swings half a metre beside a hider
- **THEN** the hoop is seen on the floor beside the hider and dust rises there

#### Scenario: Reduced motion
- **WHEN** the player has reduced motion on
- **THEN** the hoop still comes down at the same place
