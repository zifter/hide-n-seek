## ADDED Requirements

### Requirement: House shells without doubled faces or slits
In the whole house and in every variant, no two shells SHALL draw faces that look the same way in the same place. A part that
stands before a wall SHALL be closed at an edge that a player can look behind.

#### Scenario: Two shells meet
- **WHEN** the test compares the shells of a variant
- **THEN** no face of one lies in a face of another

#### Scenario: Beam beside the attic stairs
- **WHEN** a player on the attic stairs looks up at the bottom beam of the attic wall
- **THEN** the beam ends at the wall, with no dark line behind it

#### Scenario: Mouse in the chimney
- **WHEN** a mouse looks out of the chimney shaft at the bedroom floor
- **THEN** it sees the closed end of the skirting, not the space behind it
