## ADDED Requirements

### Requirement: Sloped roof over stepped collision

Where the collision of a roof is a stair of boxes, its shell SHALL show a sloped roof that lies behind the boxes, with beams in their outer corners. Between a beam and the roof there SHALL be no opening that a mouse could take for a way.

#### Scenario: A mouse looks up at the roof of the attic

- **WHEN** a mouse looks at the roof from the floor or from the crates
- **THEN** it sees beams, struts and boards, and the only open way is the one under the eaves, marked by a light board

### Requirement: Light of the attic

The attic SHALL be warm and dusty, with patches of sun on the floor where the light of the roof windows falls.

#### Scenario: A player crosses the attic

- **WHEN** a player looks along the attic
- **THEN** the roof windows glow, the patches of sun lie on the floor beside them, and the model aeroplane stands in the light of the widest window
