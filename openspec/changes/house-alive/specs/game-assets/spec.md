## ADDED Requirements

### Requirement: Things nobody can touch

A room of the house MAY have one model of things that make it look lived in. It SHALL have no collision, and every part of it SHALL be where neither the cat nor a mouse can be: on a wall, at least 2 m over the floor and over every jump from the furniture, inside a solid piece, on top of one that is too high to reach, or drawn on the floor less than 1 cm high. No part SHALL be in a doorway or a mouse hole, or look like something a mouse can turn into.

#### Scenario: A round with some rooms shut

- **WHEN** a round opens the landing and shuts the bathroom
- **THEN** the landing's washing, pictures and quilt are there, and none of them is in the way of a body

#### Scenario: Budget

- **WHEN** a room's model has more than 12000 triangles near or 3000 far, or more than 700 KB
- **THEN** the asset check fails

#### Scenario: A glimpse through a doorway

- **WHEN** a player sees a strip of a room through its door
- **THEN** only those materials of its shell and its dressing are drawn that have something in that strip, and nothing in it is missing
