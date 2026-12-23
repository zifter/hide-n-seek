## ADDED Requirements

### Requirement: Bots and the light
Bots SHALL use cords and the fuse box by the same rules as people. A seeker bot SHALL perceive in a dark room only what a
person's cat is sent and shown there. It SHALL hear the click of a cord, and when it is not after a mouse it SHALL go there
if it is near enough, switch the light on and search that room. Mouse bots SHALL sometimes pull a cord near them, and not all
at once.

#### Scenario: Cat bot in a dark room
- **WHEN** a mouse sits 5 m from a cat bot in a dark room
- **THEN** the cat bot does not perceive it

#### Scenario: Cat bot hears a click
- **WHEN** a cord is pulled in the next room while a cat bot searches
- **THEN** it goes to that cord and switches the light on again

#### Scenario: Mouse bot at a cord
- **WHEN** many evening rounds are played by bots
- **THEN** mouse bots pull cords in some of them, and rarely two at the same time
