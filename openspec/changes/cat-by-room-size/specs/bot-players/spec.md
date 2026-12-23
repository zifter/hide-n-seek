## ADDED Requirements

### Requirement: The level fits the number of mice
With many mice for the hiding spots of the map the seeker bot SHALL react slower than with few, so that the share of mice
caught stays near the range of its difficulty. The level SHALL NOT change when mice are caught.

#### Scenario: A small room on a small map
- **WHEN** two or three players play on the flat
- **THEN** the bots play the difficulty's own numbers

#### Scenario: Mice are caught
- **WHEN** a mouse is caught and plays on as a ghost
- **THEN** the seeker bot keeps the level it began the round with

### Requirement: The level fits the map
On a map with a longer way round all hiding spots the seeker bot SHALL react, aim, walk and notice disguises better, and
mouse bots SHALL wait longer without the cat before they go for cheese.

#### Scenario: A big house
- **WHEN** the same players play on a map where the cat walks twice as far to look at every hiding spot
- **THEN** the seeker bot reacts sooner and notices disguises more often than on the flat

### Requirement: Limits of a fitted level
In every room and on every map a seeker bot SHALL run slower than a mouse, and a harder level SHALL NOT react slower or
aim worse than an easier one.

#### Scenario: The hardest cat on the longest way round
- **WHEN** a Hard seeker bot chases a mouse on the largest map
- **THEN** a mouse that runs without cheese gets away from it in the open
