## ADDED Requirements

### Requirement: The live game plays the house
Every round of the live game SHALL be played in a house grown around the flat, with 14 areas on four storeys. One
constant in the code SHALL put all rounds back in the flat, and the flat SHALL stay playable for that. A development server
started with `DEV_MAP` SHALL play the map named there.

#### Scenario: Development server with the switch
- **WHEN** a development server runs with `DEV_MAP=house:garden-flat` and a player starts a solo round
- **THEN** the client draws and the room server runs the same house layout, with bots

#### Scenario: Live game
- **WHEN** a room plays two rounds in a row
- **THEN** each round opens another variant of the house, and no piece of it is a plain block

#### Scenario: Back to the flat
- **WHEN** the constant says the flat and the game is deployed
- **THEN** every round chosen from then on is in the flat, a round that was open or loading in the house can still be played, and
  all tests pass without a change

### Requirement: A small first load
Before a player is in a room, the game SHALL load only the house's living room, which the menu shows. Opening the page SHALL take
less than 8 MB.

#### Scenario: First visit
- **WHEN** a player opens the page for the first time
- **THEN** the menu shows the living room, and no model of another room was loaded

### Requirement: House variants by round
Every round in the house SHALL open one variant, a connected group of rooms, with the ways to all other rooms shut off by
doors, boards and lids that no body passes. The number of players SHALL set only how much is open: 3 to 6 rooms for 2-5 players,
5 to 8 for 6-8 and 8 to 10 for 9-10. The variants for 2-5 players SHALL together show every room of the house.

#### Scenario: Small round upstairs
- **WHEN** four players get the variant of the bedrooms
- **THEN** the cat, the mice, both mouse holes and all cheese are on the upper floor, and the doors to the stair hall and the attic are locked

### Requirement: Order of the house variants
The variants SHALL come in a random order for each room of players, and none SHALL return before the others of its size were
played, while the size stays the same. A variant with a room that has no art SHALL NOT be used in the live game.

#### Scenario: An evening in one room
- **WHEN** four players play as many rounds as there are small variants
- **THEN** they have played each of them once

### Requirement: Search time in the house
The search in the house SHALL take 120 s for 2-5 players, 150 s for 6-8 and 200 s for 9-10.

#### Scenario: Seven players
- **WHEN** seven players start a round in the house
- **THEN** the cat searches for 150 s

### Requirement: Fair house variants
In every house variant, a mouse SHALL have at least two ways out of every room, every place a mouse can stand SHALL be within
reach of the net from some place the cat can stand, and every cheese place SHALL be 10 to 40 m from the nearest mouse hole for a carrier. A variant SHALL
have at least four such cheese places. An object that mice can disguise as SHALL stand within 3 m of every hiding spot. A bot cat SHALL be able to see and to catch a mouse in every
hiding spot except on the wall shelf.

#### Scenario: Way out
- **WHEN** the cat comes in through one way into a room
- **THEN** a mouse in it has another way out

#### Scenario: Carrier route
- **WHEN** a carrier leaves any cheese place of the variant
- **THEN** it reaches a mouse hole without jumping, after 10 to 40 m
