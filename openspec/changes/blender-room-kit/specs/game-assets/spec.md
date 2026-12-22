## ADDED Requirements

### Requirement: Room ambient maps
A lightmapped room GLB SHALL use TEXCOORD_1 and a WebP sibling named in its manifest entry, storing half the indirect multiplier encoded in sRGB.

#### Scenario: Room with a direct key
- **WHEN** a room is baked
- **THEN** the map contains ambient occlusion and indirect bounce only, leaving the sun and its shadows dynamic
