# Spec Delta: level-mechanisms

## Purpose

Moving parts of a level and how they behave for every body, with the fairness rules that keep
hide-and-seek winnable on them. This change adds belts and the rule that no mechanism is required.

## ADDED Requirements

### Requirement: Belts carry whoever stands on them
A belt SHALL move anyone whose feet stand on it in its direction at its speed, added to their own
movement, for the cat, mice, carriers, disguised hiders and bots alike. A belt SHALL be boardable
by a step, so carriers can use it, and SHALL leave a walkway beside it wide enough for the cat.
A belt SHALL show its direction.

#### Scenario: Riding the belt west
- **WHEN** a mouse runs west along the parcel belt
- **THEN** the mouse moves at its walking speed plus the belt speed

#### Scenario: Walking against the belt
- **WHEN** a carrier walks east on the westbound belt
- **THEN** the carrier moves east at the carry speed minus the belt speed

#### Scenario: The cat beside the belt
- **WHEN** the cat walks east along the corridor on either side of the belt
- **THEN** the cat stays on the walkway at its normal speed without touching the belt

#### Scenario: A trap beside the belt
- **WHEN** a mouse rides the belt past a mousetrap set on the floor beside it
- **THEN** the trap does not hold the mouse

#### Scenario: Riding off the end
- **WHEN** a mouse stands still on the belt until it reaches the west end
- **THEN** the belt carries it off the end onto the floor, the same for every player and the server

#### Scenario: Cheese dropped on the belt
- **WHEN** a carrier drops cheese on the belt
- **THEN** the cheese appears at once on the floor just past the belt's west end, where the belt would leave it

### Requirement: No mechanism is ever required
Every tier of a map SHALL meet the seeker's spare-time target and the carry-distance rule, and
every hide spot, cheese spot and exit SHALL be reachable, with every mechanism other than belts
taken away. Mechanisms SHALL only add routes.

#### Scenario: A blockout that needs the lift
- **WHEN** a level places a hide spot that can be reached only by riding a lift
- **THEN** the level check fails and names the spot
