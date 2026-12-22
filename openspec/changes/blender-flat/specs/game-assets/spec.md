## ADDED Requirements

### Requirement: Reproducible Blender assets
Blender-authored models SHALL have headless sources and baked ambient occlusion. Studio captures SHALL show the exported GLB after reimport.

#### Scenario: Armchair comparison
- **WHEN** an artist rebuilds the chair
- **THEN** front, rear and fabric views show the actual export with unchanged placement and collision
