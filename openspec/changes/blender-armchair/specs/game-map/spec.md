## ADDED Requirements

### Requirement: Blender assets are reproducible
A map asset authored in Blender SHALL be built by a script in the repository that runs headless, and
SHALL keep the collision boxes, origin and facing of the placement it is made for.

#### Scenario: Rebuilding the armchair
- **WHEN** the armchair's build script runs in headless Blender
- **THEN** it writes a GLB with LOD0 and LOD1 inside the furniture budget, whose vertices lie in the
  armchair's collision boxes
