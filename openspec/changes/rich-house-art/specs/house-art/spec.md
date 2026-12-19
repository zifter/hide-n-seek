# Spec Delta

## Purpose

Gives the game a warm, cozy, toy-like look: real art for the house, characters with animation,
lighting and shadows, built from CC0 or in-repository assets, dressed from the level data and kept
within a phone rendering budget.

## ADDED Requirements

### Requirement: Consistent toy-diorama art style
The game SHALL render the level, props and characters in one low-poly stylized style: chunky
bevelled shapes, a shared warm color palette, few small textures, soft lighting. No grey-box
placeholder SHALL remain visible in a normal round once the art has loaded.

#### Scenario: Round with art loaded
- **WHEN** a round starts after the art has loaded
- **THEN** every wall, floor, furniture item, prop and character uses its final art, and no untextured placeholder box is visible

### Requirement: Only licensed assets ship
Every shipped art file SHALL be either CC0 or made in this repository, with license evidence per
file: a provenance record that lists its input files with hashes, the locked source archive each
came from (URL, retrieval date, archive hash), the hash of that pack's license text kept in the
repository, and the transform steps. CI SHALL fail when any link of this chain is missing, a hash
does not match, or a license is not CC0 or own work.

#### Scenario: Unlisted file
- **WHEN** a pull request adds a model to the shipped assets without a provenance record
- **THEN** the CI asset check fails and names the file

#### Scenario: Changed source pack
- **WHEN** a re-downloaded pack has a different archive hash or license text than the lock
- **THEN** the asset build stops before producing output and names the pack

#### Scenario: Output made from two packs
- **WHEN** a shipped glTF combines a model from one pack with a texture from another
- **THEN** its provenance lists both inputs with their packs and licenses

### Requirement: Compressed asset pipeline
Art SHALL be built from pinned source packs by a reproducible script into compressed glTF files
(quantized and meshopt-compressed geometry, WebP or KTX2 textures of at most 512 px, LODs for
items over 500 triangles) with content-hashed names and a manifest. Rebuilding from the same
sources SHALL give the same files.

#### Scenario: Rebuild check
- **WHEN** CI rebuilds the assets from the pinned sources
- **THEN** the output file hashes equal the committed manifest

### Requirement: Level dressing from level data
The client SHALL build the visible level from the dressing entries, zones and anchors of the level
data, with no hand-placed art outside that data. Static items SHALL be merged per zone and
material, repeated clutter SHALL be instanced, and interactive objects SHALL stay separate so they
can animate. Only the current zone and its neighbours SHALL be drawn.

#### Scenario: New clutter in level data
- **WHEN** the level data adds ten more books to a shelf
- **THEN** they appear in the game without client code changes and add no more than one draw call to that zone

#### Scenario: Far zone
- **WHEN** the player stands in a zone
- **THEN** zones that are neither that zone nor its neighbours in the level data are not drawn

### Requirement: Art agrees with collision
For every item marked solid in the level data, the visible model SHALL lie within 5 cm of its
listed colliders, and nothing that looks solid SHALL lack a collider. Decor-only
items SHALL not look like cover. A check SHALL compare the art bounds with the level's collision
data and fail on a mismatch.

#### Scenario: Sofa gap
- **WHEN** the collision leaves a gap under a sofa that a crouched mouse fits through
- **THEN** the sofa model shows the gap at the same height, and the check passes

#### Scenario: Oversized model
- **WHEN** a dressing entry uses a model 20 cm wider than its collision box
- **THEN** the art-collision check fails and names the item

### Requirement: Gap validation against the level data
A tool SHALL sweep a body of each allowed kind along every navigation move against the art meshes
and fail when art blocks a passage that the collision allows. It SHALL also fail when the art shows
an opening at mouse height where the collision is solid.

#### Scenario: Art blocks a crouch passage
- **WHEN** a dressing item's tablecloth hangs into a crouch move under a table
- **THEN** the gap check fails and names the move and the item

#### Scenario: Painted hole in a solid wall
- **WHEN** a decor item shows a mouse-sized opening on a wall whose collision is solid
- **THEN** the false-gap check fails and names the item

### Requirement: Sightline validation against the level data
A tool SHALL compare line of sight through collision boxes (what the server uses) with line of sight
through art meshes (what players see), from the body points of every hiding spot to the seeker eye
at every navigation node within 16 m. Segments through window openings SHALL be skipped, because
glass is visible but blocks the net by design. Each zone SHALL have at most 2% mismatching segments
and each hiding spot at most 10%, and the report SHALL list the worst spots and items.

#### Scenario: Catchable but invisible
- **WHEN** a dense plant model hides a hiding spot from the seeker while the server's line of sight is free
- **THEN** the segments count as mismatches and the spot appears in the report, failing CI if over the limit

#### Scenario: Window between seeker and spot
- **WHEN** a hiding spot in the garden is seen from the kitchen only through a window
- **THEN** those segments are skipped and do not count as mismatches

### Requirement: Visibility survives culling and LODs
The sightline check SHALL use what a player at the viewer position actually draws at each quality
level: only the viewer's zone and its neighbours, each item at the LOD for its distance, and clutter
within the draw distance. Solid items and the instances listed as a hide spot's cover SHALL never be
distance-culled. A
hiding spot or cover item within 16 m and in line of sight SHALL never sit in a zone that is not
drawn.

#### Scenario: Cover in a culled zone
- **WHEN** a hiding spot in the hallway is in line of sight 10 m from a kitchen node, but the hallway is not a neighbour of the kitchen in the level data
- **THEN** the check fails and asks for the zone neighbour to be added

#### Scenario: LOD opens a gap
- **WHEN** a sofa's lowest LOD, shown at 12 m, removes the skirt that hides the gap under it
- **THEN** the check fails for that LOD and names the item

#### Scenario: Distance-culled cover
- **WHEN** a decor basket listed in a hide spot's cover would be culled at 8 m on Low
- **THEN** the renderer keeps it, and the check fails if any build culls it

### Requirement: Lighting and shadows
The level SHALL be lit by an ambient light, a warm sun with shadows (static shadow map on Medium,
dynamic with character shadows on High), ambient occlusion baked in world space for each placed item
so that it is the same whether the item is merged, instanced or separate, and lamps that light their
surroundings with light pools. Characters SHALL have a contact shadow at every quality level.
Lamp pranks SHALL flicker the lamp's light and pool, not only the bulb.

#### Scenario: Grounded furniture
- **WHEN** a player looks at a table at Medium quality
- **THEN** the table casts a shadow on the floor and its legs show darkened contact areas

#### Scenario: AO across a zone border
- **WHEN** a floor meets a wall where two zone batches join
- **THEN** the baked AO values of coincident vertices differ by at most 0.05 and no seam is visible

#### Scenario: Instanced books
- **WHEN** books on a shelf are drawn as instances
- **THEN** each book is darkened by the AO of its place on the shelf, matching a merged book at the same place

#### Scenario: Flickering lamp
- **WHEN** a ghost pranks a lamp
- **THEN** the lamp's bulb and its light pool flicker together

### Requirement: Animated characters
Mice SHALL be cute low-poly mouse characters with the player color on an accessory (not the whole
body), and SHALL play idle, run, crouch, crouch-walk, jump, carry, caught and ghost animations
chosen from their synced state. The seeker SHALL be a character with a modelled net and SHALL play
idle, walk, wind-up and swing animations, with the swing in sync with the server swing events.

#### Scenario: Crouching mouse
- **WHEN** a remote mouse crouches and walks under a table
- **THEN** other players see the crouch-walk animation and the mouse's player-colored scarf

#### Scenario: Caught
- **WHEN** a mouse is caught by the net
- **THEN** every player who can see it sees the caught animation before it turns into a ghost

#### Scenario: Swing timing
- **WHEN** the seeker starts a swing
- **THEN** observers see the wind-up begin as soon as the swing start arrives and the swing complete in the server's swing time

### Requirement: Props and game objects art
The five disguise props SHALL have models that match their collision sizes, with color variants.
Cheese, mouse holes, crumbs, doors, lamps, the net, mousetraps and poppers SHALL have final models.
Mouse holes SHALL be readable from across a room.

#### Scenario: Finding the hole
- **WHEN** a carrier enters a room with a mouse hole
- **THEN** the hole is visible as an arch in the baseboard with a marker that stands out from the wall

### Requirement: Download size gates
CI SHALL fail when the first visit exceeds its size budget, counting every byte a cold visit needs
before the first round: HTML, JS and CSS bundles, fonts, glTF and texture decoders (JS and WASM), the
asset manifest and all assets of the shipped level for the first round. It SHALL also check the
per-file limit and the Workers Static Assets deploy limits, and report the difference from `main`.

#### Scenario: Decoder added
- **WHEN** a pull request adds the KTX2 transcoder and the first-visit total goes over 8 MB
- **THEN** the size check fails and lists the transcoder's size

### Requirement: Graphics quality setting
The pause menu SHALL offer Auto, Low, Medium and High graphics quality, remembered on the device.
Auto SHALL start at Medium on phones and High on desktops and step down one level when the frame
rate stays below 30 fps (median frame time above 1000/30 ms (about 33.33 ms) over a sliding 5 s window, ignoring 3 s
after loading or a change), at most twice per session and never upward during a round.

#### Scenario: Weak phone
- **WHEN** a phone on Auto renders at a median of 40 ms per frame for 5 s
- **THEN** the quality drops to Low and the setting shows "Auto (Low)"

#### Scenario: Short spike
- **WHEN** a phone on Auto drops below 30 fps for 2 s during a busy moment and then recovers
- **THEN** the quality stays the same

#### Scenario: Manual choice
- **WHEN** a player chooses High on a desktop and reloads the page
- **THEN** the game starts at High

### Requirement: Loading with a fallback
Art SHALL start loading when the "Play solo" panel opens, when a direct room link opens the join
form, or when the lobby is shown, whichever comes first, with one shared load and a visible
progress indicator. If a round starts before
the art is loaded, the client SHALL draw the level's collision boxes as a fallback and swap in the
art when ready. A failed download SHALL be retried twice and then leave the fallback in place
without blocking play.

#### Scenario: Solo start
- **WHEN** a player opens "Play solo", spends 10 s choosing settings and confirms
- **THEN** the art has been loading for those 10 s, and the first round shows the loaded part at once

#### Scenario: Direct link
- **WHEN** a friend opens a room link and types a name on the join form
- **THEN** the art starts loading while the form is shown

#### Scenario: Slow network
- **WHEN** a player on a slow connection joins just before the host starts
- **THEN** the round plays with the fallback boxes until the art arrives, then the art replaces them without a reload

### Requirement: Readable HUD over art
HUD text SHALL stay readable over bright and dark scenes (backdrop or outline), and the seeker's
hiding-phase screen SHALL show a styled waiting view instead of a plain black screen, without
revealing anything about the level or the hiders.

#### Scenario: Bright kitchen
- **WHEN** the timer is shown over a cream kitchen wall
- **THEN** the timer and counters remain readable
