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
Every shipped art file SHALL be either CC0 or made in this repository, and SHALL be listed in the
asset license ledger with its source, author, license and fetch date. CI SHALL fail when a shipped
art file has no ledger entry or a license other than CC0 or own work.

#### Scenario: Unlisted file
- **WHEN** a pull request adds a model to the shipped assets without a ledger entry
- **THEN** the CI asset check fails and names the file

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
For every solid item, the visible model SHALL lie within 5 cm of its collision boxes, and openings
that the collision leaves (gaps under furniture, spaces behind cupboards) SHALL look open.
Decor-only items SHALL not look like cover. A check SHALL compare the art bounds with the level's
collision data and fail on a mismatch.

#### Scenario: Sofa gap
- **WHEN** the collision leaves a gap under a sofa that a crouched mouse fits through
- **THEN** the sofa model shows the gap at the same height, and the check passes

#### Scenario: Oversized model
- **WHEN** a dressing entry uses a model 20 cm wider than its collision box
- **THEN** the art-collision check fails and names the item

### Requirement: Lighting and shadows
The level SHALL be lit by an ambient light, a warm sun with shadows (static shadow map on Medium,
dynamic with character shadows on High), baked ambient occlusion, and lamps that light their
surroundings with light pools. Characters SHALL have a contact shadow at every quality level.
Lamp pranks SHALL flicker the lamp's light and pool, not only the bulb.

#### Scenario: Grounded furniture
- **WHEN** a player looks at a table at Medium quality
- **THEN** the table casts a shadow on the floor and its legs show darkened contact areas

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

### Requirement: Graphics quality setting
The pause menu SHALL offer Auto, Low, Medium and High graphics quality, remembered on the device.
Auto SHALL start at Medium on phones and High on desktops and step down one level when the median
frame time over 5 s stays above 30 ms, at most twice per session and never upward during a round.

#### Scenario: Weak phone
- **WHEN** a phone on Auto renders at a median of 40 ms per frame for 5 s
- **THEN** the quality drops to Low and the setting shows "Auto (Low)"

#### Scenario: Manual choice
- **WHEN** a player chooses High on a desktop and reloads the page
- **THEN** the game starts at High

### Requirement: Loading with a fallback
Art SHALL start loading in the lobby with a visible progress indicator. If a round starts before
the art is loaded, the client SHALL draw the level's collision boxes as a fallback and swap in the
art when ready. A failed download SHALL be retried twice and then leave the fallback in place
without blocking play.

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
