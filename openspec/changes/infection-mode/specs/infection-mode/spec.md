## ADDED Requirements

### Requirement: Choosing Infection
The host SHALL choose between Hide and seek, the default, and Infection for the next rounds, and a solo player SHALL do so with the
other practice settings. Infection SHALL need five players, bots included. With fewer it SHALL be shown with the reason and the server
SHALL refuse it. If fewer are there when a round starts, that round SHALL be Hide and seek and everybody SHALL be told.

#### Scenario: Four players
- **WHEN** the host of a room with four players looks at the modes
- **THEN** Infection is there with the reason why it cannot be chosen

#### Scenario: One has left
- **WHEN** Infection is chosen and only four are left when the round starts
- **THEN** the round is Hide and seek, everybody is told, and the next round with five is Infection again

### Requirement: Caught mice turn into cats
In Infection a round SHALL begin with one cat. A caught mouse SHALL turn into a cat where it was caught, or on the nearest place in
reach where a cat fits. For three seconds it SHALL neither move nor catch, and then hunt with the hand net. Everybody in the room
SHALL know which mice have turned.

#### Scenario: Just turned
- **WHEN** a mouse has been a cat for one second and swings its net at a mouse beside it
- **THEN** nothing is caught

#### Scenario: Under a sofa
- **WHEN** a mouse is caught where no cat fits
- **THEN** it turns into a cat beside that place, in the same room

#### Scenario: Close to a wall
- **WHEN** a mouse is caught close to a wall where no cat fits, and the nearest place for a cat is on the other side of the wall
- **THEN** it turns into a cat on its own side

#### Scenario: On top of a cupboard
- **WHEN** a mouse is caught on furniture from which no cat finds a way
- **THEN** it turns into a cat on the floor of the same room

### Requirement: Showing who is a cat
In Infection every cat SHALL wear the colour of its player on the scarf. Cats SHALL see the names of other cats, and mice the name of
a new cat until it can hunt. The page SHALL tell a caught mouse
that it is a cat now and when it can hunt, and everybody how many mice are left and who the last one is. The results and the hiding
places plan SHALL show who turned whom, in the order it happened.

#### Scenario: Three seconds
- **WHEN** a player's mouse has just turned
- **THEN** the page shows the seconds until the hunt, and the net cannot be swung

### Requirement: What new cats have
Only the first cat SHALL have the echo and items from the shop, and only it SHALL be told what they show. Every cat SHALL see mice in
the dark by its own lantern only, and other cats always. There SHALL be no cage, no net gun, no ghosts and no pranks.

#### Scenario: Two cats in the dark
- **WHEN** a mouse is near one cat in a dark room and far from the other
- **THEN** only the near cat is sent where it is

#### Scenario: Cheese dropped far away in the dark
- **WHEN** a cat catches a mouse with cheese in the dark, far from another cat
- **THEN** the other cat is told of the catch, but not of the cheese

### Requirement: The last mouse wins
When one mouse is left it SHALL have won. The round SHALL go on for at most 20 seconds, as a finale, or until its time is up. If the
time is up with several mice left, all of them SHALL have won. If one swing catches all that were left, those SHALL have won. A
mouse that left the room SHALL NOT win.

#### Scenario: Caught in the hunt
- **WHEN** the last mouse is caught 5 s after the one before it
- **THEN** the round ends and that mouse has won

#### Scenario: Nobody is quick enough
- **WHEN** three mice are left when the time is up
- **THEN** all three have won

### Requirement: Points in Infection
A mouse SHALL get its points for the time it was a mouse and for cheese, also when it has turned since. A winner SHALL get the points
of a mouse that was never caught, and the last mouse extra points if it is still free after the hunt. Every cat SHALL get the points for
its own catches. The third piece of cheese SHALL NOT end the round.

#### Scenario: Mouse and cat in one round
- **WHEN** a mouse has brought a piece of cheese, turned, and caught two mice
- **THEN** it gets the points for its time, for the cheese and for two catches

### Requirement: Leaving in Infection
When a cat leaves, the round SHALL go on while there is another cat, and end as in Hide and seek when there is none. A player who
comes back within the grace time SHALL be what it was, with the rest of its three seconds.

#### Scenario: The first cat leaves
- **WHEN** the first cat leaves for good and one mouse has turned
- **THEN** that one hunts on, and nobody has the echo
