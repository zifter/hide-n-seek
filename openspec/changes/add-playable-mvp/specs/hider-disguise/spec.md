# Spec Delta

## Purpose

Lets hiders turn into a small household object for a short time, with limited server-tracked
charges and a visible flaw, so that hiding in plain sight is possible but an attentive seeker can
still spot it.

## ADDED Requirements

### Requirement: Disguise charges
Each hider SHALL start every round with one disguise charge and hold at most one. Using a charge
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
A disguised hider SHALL use the object's size as their body for collision and for the net.
Every allowed object fits inside the mouse body, so transforming never gets stuck in geometry.
While disguised, the hider SHALL move at 40% of walking speed and SHALL NOT jump or crouch.

#### Scenario: Moving as a slipper
- **WHEN** a disguised hider pushes the joystick or WASD
- **THEN** the object slides slowly in that direction and jump and crouch do nothing

#### Scenario: Speed check
- **WHEN** a disguised hider's client reports movement faster than the disguised speed allows
- **THEN** the server rejects it and sends a correction

### Requirement: Disguise duration and returning
A disguise SHALL last until the hider returns to mouse form with the transform control, is
caught, or 45 seconds pass, or the round ends. Transforming and returning both show a short
"poof" that anyone allowed to see that hider can see.

#### Scenario: Return by choice
- **WHEN** a disguised hider presses the transform control again
- **THEN** the hider becomes a mouse at the same place at once

#### Scenario: Time runs out
- **WHEN** a hider stays disguised for 45 seconds
- **THEN** the hider turns back into a mouse automatically

### Requirement: The disguise is slightly wrong
A disguised hider SHALL look almost, but not exactly, like the real object: a slightly wrong tint
compared with the real objects of that kind, and a short blink or wobble every few seconds at
random intervals. An attentive seeker can spot the difference.

#### Scenario: Seeker compares two mugs
- **WHEN** the seeker looks at a real mug and a disguised hider as a mug side by side for 10 seconds
- **THEN** the disguised mug has a different tint and blinks or wobbles at least once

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
