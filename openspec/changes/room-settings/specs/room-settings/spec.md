## ADDED Requirements

### Requirement: Rules of the round
A room SHALL have these rules, each with a default that is the usual game: seeking time (short, normal, long; default normal), pause
after a round (auto, 5, 15 or 30 s; default auto), light (usual, always day, always evening; default usual), and the cat's echo, the
cage with the rescue, and the shop with coins (on or off; default on). With all defaults the game SHALL play as without settings.

#### Scenario: Seeking time
- **WHEN** a round starts with short or long seeking
- **THEN** seeking lasts 0.75 or 1.5 times the usual time for the house and the players, in whole 5 s

#### Scenario: Light
- **WHEN** the light is always evening and the next house has lamps
- **THEN** the next round is an evening round

#### Scenario: No echo
- **WHEN** a round is played without the echo
- **THEN** the cat cannot call and no control or rule mentions the echo

#### Scenario: No cage
- **WHEN** a mouse is caught in a round without the cage
- **THEN** it becomes a ghost, and the house has no cage

#### Scenario: No shop
- **WHEN** the shop is switched off after somebody bought an item for the next round
- **THEN** they get their coins back, and nobody earns, spends or sees coins until it is on again

### Requirement: Who changes the settings
The server SHALL accept changes of the mode, the bots and the rules only from the host, only between rounds, and only with known
values. Everybody in the room SHALL see the chosen values. They SHALL stay for the next rounds and for a new host.

#### Scenario: A guest tries
- **WHEN** a player who is not the host sends a change
- **THEN** the room does not change

#### Scenario: Unknown value
- **WHEN** the host sends a pause of 7 s
- **THEN** the pause does not change

#### Scenario: New host
- **WHEN** the host leaves
- **THEN** the settings stay, and the new host can change them

### Requirement: Back to the usual rules
The host and a solo player SHALL be able to return the mode and all rules to the defaults with one button. The number and the level of
the bots and who seeks SHALL stay.

#### Scenario: Reset
- **WHEN** the host has chosen Infection and no echo and presses the button
- **THEN** the next round is Hide and seek with the echo

### Requirement: Settings are remembered
The device of the host SHALL remember the mode and the rules the host chose and give them to the next room it creates. The practice
screen SHALL remember its own.

#### Scenario: Next room
- **WHEN** a host chose a pause of 30 s and later creates another room
- **THEN** that room begins with a pause of 30 s

### Requirement: Settings without effect
A setting that does nothing in the mode the next round is played in SHALL be shown as unavailable with the reason.

#### Scenario: Cage in Infection
- **WHEN** Infection is chosen and there are enough players for it
- **THEN** the cage cannot be changed, and it says that Infection has no cage
