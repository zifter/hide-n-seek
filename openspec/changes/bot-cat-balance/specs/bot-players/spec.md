## ADDED Requirements

### Requirement: Noticing depends on movement
A seeker bot SHALL notice a moving mouse after its reaction time, and a mouse that sits still later: the
farther away it is and the less of it shows, the later, at most twelve reaction times. A mouse that was
noticed SHALL stay noticed while it is in view.

#### Scenario: Sitting still pays
- **WHEN** a normal cat bot looks across a room at a half-hidden mouse that does not move
- **THEN** it needs several times its reaction time to notice it, and only its reaction time once the mouse runs

### Requirement: A bot round lasts
Difficulties SHALL be tuned so that, in simulated rounds with four bot mice, an easy cat bot catches
fewer mice than a normal one and a normal one fewer than a hard one, a normal cat bot does not catch
half of them in the first 30 s of seeking, and a hard one not in the first 15 s.

#### Scenario: A normal solo round
- **WHEN** a player hides with four bot mice from a normal cat bot
- **THEN** the cat is usually still searching half a minute after seeking starts

### Requirement: The cat bot keeps moving
A seeker bot SHALL NOT go to and fro on one spot between mice it perceives. When a chase gets it
nowhere for some seconds it SHALL search elsewhere.

#### Scenario: Mice across a table
- **WHEN** a cat bot sees three still mice across the coffee table
- **THEN** it walks around the table or goes on searching, and does not stay in one place for 10 s

## MODIFIED Requirements

### Requirement: Seeker bot behaviour
A seeker bot SHALL search hiding spots in an order based on spot exposure, distance and its memory
of spots it has checked, SHALL chase and swing at mice it perceives, and SHALL react only to the
observable clues of the shared clue rules. It SHALL walk while it searches and run only when it chases,
SHALL keep facing where it swung until the net has landed, and SHALL give up on a mouse that its net
cannot reach or that it has chased for longer than its patience.

#### Scenario: Searching a room
- **WHEN** the seeking phase starts and no mouse is perceived
- **THEN** the seeker bot visits hiding spots, checking each one, instead of standing still or walking randomly

#### Scenario: Chasing a perceived mouse
- **WHEN** a seeker bot perceives a mouse within reach range and angle
- **THEN** it swings at it after its swing delay, with the aim error of its difficulty

#### Scenario: Losing a mouse
- **WHEN** a chased mouse gets out of the cat bot's view
- **THEN** the cat runs to where it last saw it, looks around and searches the spots nearby first

### Requirement: Mouse bot behaviour
During hiding, mouse bots SHALL each choose a different hiding spot and get there; they MAY
disguise next to matching props when they have a charge (there is no crouching: remove-crouch). During
seeking they SHALL stay still while they do not perceive the seeker or it only walks by, flee along
mouse routes that keep clear of it when it runs at them or stands over them, and attempt cheese runs
after the seeker has not been perceived for a while.

#### Scenario: Spread out
- **WHEN** five mouse bots hide in one round
- **THEN** no two of them choose the same hiding spot

#### Scenario: A person is already there
- **WHEN** a mouse bot on its way to its hiding spot sees a person's mouse sitting in it
- **THEN** it goes to another free spot

#### Scenario: Seeker approaches
- **WHEN** a mouse bot perceives the seeker closer than its flee distance and running at it
- **THEN** it runs to another hiding spot that is far from the seeker along the seeker's paths

#### Scenario: Seeker walks by
- **WHEN** a searching seeker walks past a hidden mouse bot at more than 1.5 m
- **THEN** the mouse bot does not move

#### Scenario: Cheese run
- **WHEN** a mouse bot has not perceived the seeker for its calm time and a cheese piece is reachable
- **THEN** it may take the piece and carry it to a mouse hole by a route without jumps

### Requirement: Bounded bot work
Bot path searches, line-of-sight tests, candidate lists and memories SHALL have fixed caps per tick
and per bot, so a single tick's bot work is bounded whatever the level and the bots' state. All bots of
a room SHALL share one cap on route searches per tick. When a cap is reached, a bot SHALL keep its
current plan instead of searching further.

#### Scenario: Unreachable goal
- **WHEN** a bot asks for a path to a goal that is unreachable for its body
- **THEN** the search stops at the expansion cap and the bot picks another known goal

#### Scenario: Many mice at once
- **WHEN** nine mouse bots see the cat run at them in the same tick
- **THEN** only as many as the shared cap allows choose a new spot in that tick, and the others in the next ones
