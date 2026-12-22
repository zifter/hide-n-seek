## ADDED Requirements

### Requirement: Grey-box house behind a development switch
The project SHALL contain a house level grown around the flat, with 14 areas on four storeys, playable on a
development server that is started with `DEV_MAP`. The live game SHALL keep its map, and a production build SHALL NOT
contain the house.

#### Scenario: Development server with the switch
- **WHEN** a development server runs with `DEV_MAP=house:S1` and a player starts a solo round
- **THEN** the client draws and the room server runs the same house layout, with bots

#### Scenario: Live game
- **WHEN** the game is built for production
- **THEN** rounds are played on the live map and the bundles have no house data

### Requirement: House layouts by size
The house SHALL open the living room, kitchen, hall and stair hall in every layout, and further wings by the number of players: one small
wing for 2-5, more for 6-8 and 9-10. Closed wings SHALL be shut off by doors that no body passes. The search SHALL take 120, 150
and 200 s for the three sizes.

#### Scenario: Small round
- **WHEN** the layout for 5 players opens the winter garden
- **THEN** the doors to the pantry, the cellar and the upper rooms are shut, and no spot, cheese place or spawn lies behind them

### Requirement: Fair house layouts
In every house layout, a mouse SHALL have at least two ways out of every room, every place a mouse can stand SHALL be within
reach of the net from some place the cat can stand, and every cheese place SHALL be 10 to 40 m from the nearest mouse hole for a carrier. An
object that mice can disguise as SHALL stand within 3 m of every hiding spot.

#### Scenario: Way out
- **WHEN** the cat comes in through one way into a room
- **THEN** a mouse in it has another way out

#### Scenario: Carrier route
- **WHEN** a carrier leaves any cheese place of the layout
- **THEN** it reaches a mouse hole without jumping, after 10 to 40 m
