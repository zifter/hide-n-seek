## ADDED Requirements

### Requirement: Map art from accepted GLBs
Every placement whose asset the owner has accepted SHALL be drawn from its GLB, listed in the asset
manifest, at the placement's position and yaw, in the frame the asset kit is modelled in: the glTF
importer's Z reflection kept and its half turn dropped.

#### Scenario: Furniture in the flat
- **WHEN** a player enters a round in the Квартира
- **THEN** the sofa, tables, chairs, kitchen and wardrobe are drawn from their textured GLBs, facing
  the way their collision boxes are shaped

### Requirement: Collision boxes are not drawn under the art
Once a placement's GLB has loaded, its collision boxes SHALL be colliders only and not drawn,
except by the development collision toggle. A placement without an accepted asset, or whose GLB
fails to load, SHALL be drawn from its boxes as a placeholder.

#### Scenario: Loaded piece
- **WHEN** the sofa GLB has loaded
- **THEN** no placeholder box of the sofa is visible

#### Scenario: GLB fails to load
- **WHEN** one furniture GLB cannot be downloaded
- **THEN** that piece is drawn as its placeholder boxes and the round plays normally

### Requirement: Cold download of the map art
The GLBs a first visit downloads (characters and every placed map asset) SHALL total under 6 MB,
so that with the client bundle (capped at 2 MB) the cold download stays under 8 MB.

#### Scenario: Asset added to the manifest
- **WHEN** a manifest change would bring the placed GLBs to 6 MB or more
- **THEN** the test suite fails
