# Spec Delta

## ADDED Requirements

### Requirement: No coplanar drawn surfaces
The drawn level SHALL have no two horizontal surfaces of different sources facing the same way within
1 mm of each other that overlap in plan, so floors, ceilings, stairs and placeholders never flicker
against each other.

#### Scenario: Shed in the garden
- **WHEN** the garden round (tier LG) is drawn
- **THEN** the shed's floor is drawn once, with a hole in the garden's floor under it

#### Scenario: Stair level with a landing
- **WHEN** a drawn step ends at the height of a landing or a floor
- **THEN** the step's top lies 2 mm below it and does not flicker
