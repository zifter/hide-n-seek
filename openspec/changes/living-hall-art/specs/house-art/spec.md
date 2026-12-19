# Spec Delta

## ADDED Requirements

### Requirement: Living room and hall art set
Every instance of the living room and the hall in the redesigned layout SHALL have art in the
shared toy-diorama style, built at its collider size, with soft decor that stays below the step
height or on a wall. The art SHALL pass the level art checks (bounds within 5 cm of the colliders,
no false openings at mouse height) against the layout's colliders.

#### Scenario: Every instance has art
- **WHEN** the asset build runs
- **THEN** the manifest has an art item for every living room and hall instance and lamp of the layout

#### Scenario: Art on the collision
- **WHEN** the living room and hall art is placed on the layout's colliders
- **THEN** the bounds, decor and false-opening checks report no issue

#### Scenario: A wrong model is caught
- **WHEN** a model pokes out of its collider by more than 5 cm
- **THEN** the check reports a bounds issue naming the instance

### Requirement: Disguise variants for the living room
The book, cactus and slipper disguise props SHALL each have at least three variants, every one at
the exact gameplay prop size, so that clusters of the same kind are not identical.

#### Scenario: Three books
- **WHEN** a shelf holds book props of variants a, b and c
- **THEN** each renders a different cover at the same 0.22 x 0.05 x 0.16 m size

### Requirement: Character clips without crouch
The mouse SHALL play idle, run, jump, carry, caught and disguise; the cat seeker idle, run, jump
and catch; the ghost idle and run. No character SHALL have a crouch clip. Looping clips SHALL be
chosen from speed, airborne and carrying. Each character SHALL stay under 3k triangles, the cat
including its net.

#### Scenario: Running with cheese
- **WHEN** a mouse runs while carrying cheese
- **THEN** it plays the carry clip with both paws holding the cheese overhead

#### Scenario: No crouch
- **WHEN** the clip list of any character is read
- **THEN** it has no crouch or crouch-walk clip

### Requirement: Event clips
The catch clip SHALL play when a swing starts, the caught clip when a mouse becomes a ghost (while
the ghost appears), and the disguise clip when a disguise starts (while the prop grows in its
place).

#### Scenario: Taking a disguise
- **WHEN** a hider takes a disguise
- **THEN** observers see the mouse spin and shrink while the prop grows, and then only the prop with its flaw

#### Scenario: Caught
- **WHEN** a mouse is caught and becomes a ghost
- **THEN** observers see the mouse's caught clip while its ghost appears in its place

### Requirement: Readable butterfly net
The seeker's net SHALL read as a butterfly net in first and third person, on Low and Medium, at 1
m and at 8 m: a handle with a grip, a round hoop and a deep bag with a visible mesh pattern that
does not vanish with distance. It SHALL be one draw call at rest, its bag SHALL sway when the net
moves, and the swing SHALL show a wind-up, a sweep in the server's swing time and a short whoosh
trail during the sweep.

#### Scenario: Far seeker
- **WHEN** a hider looks at the seeker from 8 m on Low quality
- **THEN** the net's hoop and bag are visible as a shape next to the cat

#### Scenario: Swing
- **WHEN** the seeker swings
- **THEN** the net winds up, sweeps across in the swing time with a pale trail that fades right after, and the bag trails behind the hoop
