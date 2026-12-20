# hider-disguise Specification

## Purpose

Lets hiders turn into a small household object for a short time, with limited server-tracked
charges and a visible flaw, so that hiding in plain sight is possible but an attentive seeker can
still spot it.

## Requirements

### Requirement: Disguise charges
Each hider SHALL start every round with one disguise charge and a cap of one (two and two with
the room economy's spare charge). While below the cap, a new charge arrives 60 s after the last
use; a cheese delivery also adds one charge up to the cap. Using a charge
starts a 60-second timer, after which a new charge becomes available. The server SHALL track
charges and timers, and SHALL reject a transform without a charge.

#### Scenario: First transform
- **WHEN** a hider transforms for the first time in a round
- **THEN** the server accepts it, the hider has no charge left, and a new charge is ready 60 seconds later

#### Scenario: No charge
- **WHEN** a hider without a charge sends a transform request
- **THEN** the server rejects it and the hider stays a mouse

#### Scenario: Charges do not stack
- **WHEN** a hider keeps an unused charge for two minutes
- **THEN** the hider still has exactly one charge

### Requirement: Disguises do not overlap
A transform SHALL be rejected without using a charge if the object would overlap a real prop or
another disguised hider. A disguised hider's move that would cause such an overlap SHALL be
corrected, so two objects never sit inside each other.

#### Scenario: Sliding into another disguise
- **WHEN** a disguised slipper slides toward a disguised mug and the next move would overlap it
- **THEN** the server rejects that move and sends a correction, and the slipper stops next to the mug

#### Scenario: Two charges and a delivery
- **WHEN** a hider with a cap of two uses both charges, and delivers cheese 10 seconds later
- **THEN** the hider gets one charge at once, and the next one arrives 60 seconds after the last use

#### Scenario: Two hiders on one spot
- **WHEN** a hider tries to transform at a spot where another hider is already a mug
- **THEN** the transform is rejected with a "no room" hint

### Requirement: Allowed objects
A hider SHALL transform only into an object from the allowed set: mug, slipper, cactus in a pot,
book, and jar. The disguise copies the nearest allowed object of the map within 3 m of the hider.
The server SHALL check this against the shared map data.

#### Scenario: Transform next to a mug
- **WHEN** a hider in the kitchen is 1.5 m from a mug on the floor and transforms
- **THEN** the hider becomes a mug

#### Scenario: Nothing nearby
- **WHEN** no allowed object is within 3 m
- **THEN** the transform control is disabled with a hint, and a forced request is rejected by the server without using the charge

### Requirement: Disguised body and movement
A disguised hider SHALL use the object's box for the net and for what others see, but SHALL
move only where the mouse body fits, so returning to mouse form is always possible. While
disguised, the hider SHALL move at 40% of walking speed and SHALL NOT jump.

#### Scenario: Moving as a slipper
- **WHEN** a disguised hider pushes the joystick or WASD
- **THEN** the object slides slowly in that direction and jump does nothing

#### Scenario: Slipper under a low cabinet
- **WHEN** a disguised slipper tries to slide into a gap lower than the mouse
- **THEN** it is blocked at the gap edge, the same as a mouse would be

#### Scenario: Speed check
- **WHEN** a disguised hider's client reports movement faster than the disguised speed allows
- **THEN** the server rejects it and sends a correction

### Requirement: Disguise state is authoritative
The server SHALL bring each hider's disguise state up to date, including any 45-second
expiry, before it resolves a swing and when it restarts. The net SHALL always test the body the
hider has at that moment.

#### Scenario: Swing at the moment of expiry
- **WHEN** a swing resolves 0.05 seconds after a hider's 45-second disguise ended but before the loop applied the expiry
- **THEN** the server applies the expiry first and tests the mouse body

#### Scenario: Restart while disguised
- **WHEN** the room server restarts while a hider is disguised
- **THEN** the hider stays disguised with the same object and start time, or returns at once if 45 seconds have passed

### Requirement: The disguise is slightly wrong
A disguised hider SHALL look almost, but not exactly, like the real object. The main clue SHALL
not depend on color: a short wobble every few seconds at random intervals and the tip of a mouse
tail peeking out. A slight tint is only an extra hint. An attentive seeker can spot the difference.

#### Scenario: Seeker compares two mugs
- **WHEN** the seeker looks at a real mug and a disguised hider as a mug side by side for 10 seconds
- **THEN** the disguised mug wobbles at least once and shows a tail tip, so a color-blind seeker can also spot it

### Requirement: Disguise visibility
The seeker SHALL see only the object, with no name label or outline. Other hiders and ghosts SHALL
see the object with the hider's name and a faint mouse outline. Restricted spectators see no hiders.
Only the hider gets their own charge state.

#### Scenario: Hider looks at a disguised friend
- **WHEN** a hider looks at another hider disguised as a book
- **THEN** they see the book with the friend's name and a faint mouse outline

#### Scenario: Seeker looks at the same book
- **WHEN** the seeker looks at that book
- **THEN** the seeker sees a plain book with the slight tint and blink, and no name or outline

### Requirement: The net catches disguised hiders
The net SHALL catch a disguised hider the same way as a mouse, using the object's body for the
swept volume and cover checks. A caught disguised hider turns back with a "poof" and becomes a
ghost.

#### Scenario: Swing at a suspicious cactus
- **WHEN** the seeker swings at a disguised cactus within reach with a clear line
- **THEN** the hider is caught and becomes a ghost

#### Scenario: Swing at a real cactus
- **WHEN** the seeker swings at a real cactus from the map
- **THEN** nothing is caught and the miss cooldown starts

### Requirement: When disguise is allowed
Hiders in play SHALL be able to transform during the hiding and seeking phases. The seeker,
ghosts and restricted spectators SHALL NOT be able to transform.

#### Scenario: Transform during hiding
- **WHEN** a hider transforms 10 seconds into the hiding phase
- **THEN** the server accepts it and the next charge is ready 60 seconds later

#### Scenario: Seeker tries to transform
- **WHEN** the seeker sends a transform request
- **THEN** the server ignores it

### Requirement: Disguise duration and returning at full height
A disguise SHALL last until the hider returns with the transform control, is caught, 45
seconds pass, or the round ends. Returning always succeeds at the same place, because the disguise
only goes where a mouse fits. Both changes show a short "poof". A request during a change or a
second activation SHALL be rejected without using a charge.

#### Scenario: Return by choice
- **WHEN** a disguised hider presses the transform control again
- **THEN** the hider becomes a mouse at the same place at once

#### Scenario: Time runs out
- **WHEN** a hider stays disguised for 45 seconds
- **THEN** the hider turns back into a mouse automatically

#### Scenario: Return under a shelf
- **WHEN** a disguised hider that slid under a shelf returns to mouse form
- **THEN** the hider becomes a mouse at the same place, at its full height

#### Scenario: Double tap
- **WHEN** a hider taps transform twice quickly and the second request arrives while the first change is in progress
- **THEN** the second request is rejected, only one charge is spent, and the hider ends up disguised once
