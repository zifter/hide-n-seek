# Spec Delta

## MODIFIED Requirements

### Requirement: Cheese spots and mouse holes
The map SHALL define 8 cheese spots in exposed places (kitchen 3, pantry 2, living room 1, attic
1, garden 1) and 2 mouse holes (living room and attic). Every mouse hole is at least 8 m from
every cheese spot, and from every cheese spot there is a route to a hole without jumping or
crouching.

#### Scenario: Carrier route
- **WHEN** a carrier, who cannot jump, leaves any cheese spot
- **THEN** they can reach at least one mouse hole by walking, stepping up and dropping down, at the mouse's full height

#### Scenario: Distance check
- **WHEN** the map data is loaded
- **THEN** every cheese spot is at least 8 m from both mouse holes
