## MODIFIED Requirements

### Requirement: Bots react only to observable clues
Bot clues SHALL be limited to what a human in the role could observe: visible crumbs or carriers, a
cheese spot seen empty after it was seen occupied, a change in the HUD counters, and pranks on
objects visible at the time of the prank. A real object that wobbles after a prank SHALL reach a
seeker bot in the same form as the wobble of a disguised hider.

#### Scenario: Prank out of view
- **WHEN** a ghost knocks over a jar the seeker bot cannot see
- **THEN** the seeker bot does not react to it

#### Scenario: Prank in view
- **WHEN** a ghost knocks over a jar in front of a seeker bot that is not after a mouse
- **THEN** the bot sometimes goes to look around there
- **AND** it does not swing at the lying jar

#### Scenario: Missing cheese not yet seen
- **WHEN** a mouse picks up a cheese piece from a spot the seeker bot has never looked at
- **THEN** the seeker bot does not know the piece is missing until it sees the spot or the delivered counter changes

### Requirement: Ghost bots
A caught bot SHALL become a ghost and MAY prank objects near the seeker, within the normal prank
cooldowns. Which objects it goes to SHALL NOT depend on where hiders are. A ghost bot SHALL not stay
within 1 m of a hiding hider for more than 2 s. Ghost bots together SHALL leave longer breaks than
the room's cooldown, so that people who are ghosts can prank too.

#### Scenario: Caught bot pranks
- **WHEN** a mouse bot is caught and the round continues for another minute
- **THEN** the ghost bot pranks at most as often as the prank cooldowns allow

#### Scenario: Many ghost bots
- **WHEN** eight ghost bots fly about and one person is a ghost
- **THEN** there are breaks in which the person's prank is accepted
