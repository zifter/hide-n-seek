## ADDED Requirements

### Requirement: World sounds
Steps, take-offs, landings, net swings and catches SHALL make short synthesized sounds at the place
where they happen, quieter with distance, from the side they are on, and muffled behind solid
geometry. A body that stands still SHALL make no sound. Steps of a mouse SHALL NOT be heard farther
than 4 m away and steps of the cat not farther than 8 m.

#### Scenario: The cat comes closer
- **WHEN** the cat walks toward a hiding mouse from another room
- **THEN** the mouse hears its steps from within 8 m, muffled at first, on the side it comes from

#### Scenario: A mouse sits still
- **WHEN** the cat stands next to a mouse that does not move
- **THEN** the cat hears nothing from it

### Requirement: A catch is seen where it happens
When a catch position is sent to a client, that client SHALL show a short puff there, at most 0.6 s
long. A restricted spectator gets no position and SHALL see and hear nothing at the place.

#### Scenario: Another mouse is caught in view
- **WHEN** the cat catches a mouse in view of a second mouse
- **THEN** the second mouse sees the puff and hears the net and the squeak
