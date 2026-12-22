## ADDED Requirements

### Requirement: The disguise explains itself
A hider SHALL see, without opening any menu, which control changes shape and which object it would become
now. When no change is possible, the HUD SHALL say why: nothing suitable is near, there is no room, or when
the next charge comes. While disguised, the HUD SHALL show the time left. The role card and the rules SHALL
list the control on every device, and the seeker SHALL be told what gives a disguise away.

#### Scenario: A new player near a cactus
- **WHEN** a new hider with a charge comes within reach of a cactus
- **THEN** the HUD names the control and the cactus

#### Scenario: Nothing suitable near
- **WHEN** a hider with a charge is out of reach of every allowed object
- **THEN** the HUD says that nothing suitable is near, and the control looks inactive

#### Scenario: On a phone
- **WHEN** a hider plays on a touch screen
- **THEN** the button shows the same state, and after the change the seconds left

### Requirement: Objects near every hiding spot
Every map SHALL have an allowed object within reach of each of its hiding spots, and several objects of
each allowed kind, so that a disguise is possible wherever hiding is.

#### Scenario: Map check
- **WHEN** the map test measures the distance from each hiding spot to the nearest allowed object
- **THEN** none is farther than the disguise range
