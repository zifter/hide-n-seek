## ADDED Requirements

### Requirement: Detailed GLB assets
Every visual asset (character, room kit, furniture, prop, and character animations) SHALL be a GLB
file loaded by Babylon.js, with modelled geometry detailed enough to read as the real object up
close, normals and UVs, PBR metallic-roughness materials with base colour, normal and
occlusion-roughness-metallic textures, and a reduced LOD for distance. Characters SHALL be skinned
with their animation clips in the same file.

#### Scenario: Close look at a prop
- **WHEN** a mouse stands next to a mug on the kitchen table
- **THEN** the mug shows a modelled rim, handle and textured glaze, not a plain cylinder

### Requirement: Budget per asset class
Each asset SHALL stay within the triangle, texture and file size budget of its class
(character, large furniture, small prop, room kit), kept in one budget file. A CI check SHALL read
every shipped GLB and fail if an asset exceeds its budget or lacks its LOD, normals, UVs or textures.

#### Scenario: Over budget
- **WHEN** a sofa GLB has more LOD0 triangles than the large furniture budget
- **THEN** CI fails and names the asset, the class and the numbers

### Requirement: Reference screenshots and owner acceptance
Each asset SHALL have committed reference screenshots rendered on a fixed stage with the game's
lights (front, three-quarter, close-up and the reduced LOD at phone distance; characters also in
idle, run and their action pose). An asset SHALL ship only after the owner accepts its screenshots.

#### Scenario: New asset
- **WHEN** a pull request adds a new prop
- **THEN** it contains the prop's reference screenshots, and the prop is placed in a map only after the owner accepts them

### Requirement: Licensed sources only
Assets SHALL be made for Nooks or come from CC0 sources, and every external source SHALL be listed
with its licence.

#### Scenario: Downloaded texture
- **WHEN** an asset uses a downloaded texture
- **THEN** its source and CC0 licence are listed in the asset licence file
