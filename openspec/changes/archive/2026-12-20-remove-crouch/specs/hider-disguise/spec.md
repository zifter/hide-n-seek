# Spec Delta

## MODIFIED Requirements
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

## ADDED Requirements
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

## REMOVED Requirements
### Requirement: Disguise duration and returning
**Reason**: Crouching is removed from the game (owner decision of 2026-12-19).
**Migration**: Replaced by "Disguise duration and returning at full height" in this change.
