## ADDED Requirements

### Requirement: Boiler room furniture

The boiler room SHALL have its own models, with the burning boiler as its landmark. What a mouse can use SHALL look usable: open spaces under the boiler, workbench and sheets, flat tops on the pipe, shelves and wood pile. What it cannot use SHALL look solid.

#### Scenario: Models follow the collision

- **WHEN** a house model is attached to its slot
- **THEN** every vertex of both levels of detail lies within 1 cm of the slot's collision boxes

#### Scenario: The boiler burns

- **WHEN** a player sees the boiler from its front, or from the floor beside it
- **THEN** the fire is visible in the door and as embers through the grates, and stays bright in the shade

### Requirement: Glowing parts

A house model MAY hold one emissive map of its own for a part that glows. Its base colour SHALL be black, so that it looks the same in any light.

#### Scenario: The asset check meets a texture in a house model

- **WHEN** a material holds an emissive map and no base map
- **THEN** the check accepts it only with a black base colour and a WebP map
