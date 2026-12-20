# character-performance Specification

## Purpose

Make role, intent and action timing legible during play while preserving the authority and visibility rules of Nooks.

## Requirements

### Requirement: Cast identity
The client SHALL distinguish the mouse by round ears, long tail, player-coloured scarf and matching backpack, the ginger seeker by pointed ears, folded striped nightcap, collar and net, and the translucent caught mouse by retained ears and scarf above a curling wisp. Bots SHALL retain their antenna. Each role SHALL support distinct facial reactions and delayed accessory motion.

#### Scenario: Role and colour at a glance
- **WHEN** two different players run past the seeker and turn away
- **THEN** each mouse shows its assigned colour from front and rear and the seeker retains a visible paw gripping the net

#### Scenario: Ghost visibility
- **WHEN** a mouse is caught
- **THEN** permitted ghost viewers see its colour on the spirit and active players see no ghost or ghost gesture

### Requirement: Locomotion and action layers
Grounded characters SHALL blend idle with fidgets, walk and run by displayed velocity, preserve stance contacts across gait changes and play takeoff, air and landing once per jump. Animation SHALL never translate the gameplay root. Carry, swing and emote SHALL preserve the relevant locomotion underneath. No crouch clips SHALL exist.

#### Scenario: Stop and jump while carrying
- **WHEN** a carrier slows to rest and jumps while still holding cheese
- **THEN** feet stop cycling at rest, the jump follows airborne state and both paws stay at the overhead load

#### Scenario: Turning during a run
- **WHEN** a visible character follows a smooth level path at normal speed and turns gradually
- **THEN** a planted paw drifts at most 2 cm for the cat or 1 cm for the mouse in world space before release

### Requirement: Event readability
The client SHALL use the existing action clock for third-person and first-person net wind-up and sweep, keep the bag trailing the hoop, and reserve success acting for confirmed catches. It SHALL show distinct disguise entry and exit, a caught reaction and ghost float, drift and local prank acting without exposing hidden players.

#### Scenario: Late swing in motion
- **WHEN** a moving seeker is first drawn partway through an attack
- **THEN** the gripping paw and net sample the current attack phase within one 30 fps frame of the shared clock, with no replayed wind-up or reset stride

#### Scenario: Miss
- **WHEN** a sweep finishes without a confirmed catch
- **THEN** the seeker recovers without a success pose and first-person arms leave the centre clear at rest

#### Scenario: Interrupted miss
- **WHEN** new action input arrives during the nominal 250 ms miss hold
- **THEN** the presentation releases without adding any gameplay cooldown or moving the catch window

#### Scenario: Existing disguise
- **WHEN** an already disguised player first becomes visible or reconnects
- **THEN** the prop appears at full size without any visible mouse or entry animation

#### Scenario: Disguise interrupted
- **WHEN** an accepted disguise ends during entry
- **THEN** the mouse returns continuously from its current pose and no duplicate prop, pack or tail remains

#### Scenario: Prank
- **WHEN** a ghost successfully pranks an object
- **THEN** the local ghost reacts and other players see only the effects already permitted by ghost-spectators

### Requirement: Mobile presentation
Each rendered role SHALL stay below 3,000 character triangles including attached net and bot marker. Low and Medium SHALL retain role, player colour, contact beats and net silhouette. The cold download SHALL remain within 8,000,000 bytes and the ten-player Medium scene SHALL sustain 30 fps on Galaxy A52 and iPhone 11. Imported assets SHALL be CC0 with per-file provenance.

#### Scenario: Crowded room
- **WHEN** the ten-character stress route is captured on both reference phones
- **THEN** the performance, geometry and download gates pass and distant animation retains the swing and catch beats
