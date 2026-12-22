## ADDED Requirements

### Requirement: Room shells of the house

Every room of the house SHALL have its own floor and wall model, built from its frozen collision boxes and dressed with the shared materials. A shell SHALL show no gap, seam or doubled face from inside its room, and its surfaces SHALL stay within 1 cm of the boxes on the side where players move.

#### Scenario: A player looks around in a room

- **WHEN** a player looks in any direction from inside a room that has its shell
- **THEN** the view ends on the front of a surface or goes through an opening of the collision

#### Scenario: A mouse hole is open

- **WHEN** a wall has a mouse hole
- **THEN** the hole has a light wooden frame that tells it from the wall at a glance

### Requirement: Light of a room

A shell SHALL carry a baked lightmap that scales the ambient light only and gives the room its own mood. The multiplier SHALL be at least 0.35 everywhere, so that no corner is a dark hiding place.

#### Scenario: The boiler room

- **WHEN** a player stands in the boiler room
- **THEN** the walls and the floor near the boiler are lit warm by the fire, and the far corners are dimmer but readable
