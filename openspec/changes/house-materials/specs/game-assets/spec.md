## ADDED Requirements

### Requirement: Shared furniture materials

House models SHALL use common textures for the materials they have in common, so that detail does not grow the download with every model. A primitive refers to one by the material name `nooks/<key>`, and `manifest.json` lists the maps of each key under `materials`.

#### Scenario: A model uses a shared material

- **WHEN** a GLB has a material named `nooks/<key>`
- **THEN** the key is listed in the manifest, the GLB holds no textures for it, and it carries average factors for the case that the textures are missing

#### Scenario: Both levels of detail match

- **WHEN** a part has LOD0 and LOD1
- **THEN** both list the same materials in the same order

#### Scenario: Map sizes

- **WHEN** the asset check runs
- **THEN** every shared map has power-of-two sides of at most 1024 pixels and at most 260 KB

### Requirement: Locked doors look locked

A doorway outside the round SHALL be shut by a door that reads as locked from both sides, with boards nailed across, a padlock, and no gap at the floor.

#### Scenario: A mouse runs to a shut doorway

- **WHEN** a player sees the door from either side
- **THEN** the boards and the padlock are visible and nothing suggests a way under it
