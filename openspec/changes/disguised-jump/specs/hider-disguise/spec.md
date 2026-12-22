## MODIFIED Requirements

### Requirement: Disguised body and movement
A disguised hider SHALL use the object's box for the net and for what others see, but SHALL
move only where the mouse body fits, so returning to mouse form is always possible. On the ground it
SHALL move at 40% of walking speed. It SHALL jump like a mouse, with the same control and height,
moving at up to 70% of walking speed in the air, and SHALL stay disguised in the air and after landing.

#### Scenario: Moving as a slipper
- **WHEN** a disguised hider pushes the joystick or WASD
- **THEN** the object slides slowly in that direction

#### Scenario: Jumping as a book
- **WHEN** a hider disguised as a book jumps toward a chair seat that a mouse can jump onto
- **THEN** the book lands on the seat, still a book, without a correction

#### Scenario: Landing next to a real object
- **WHEN** a disguised hider comes down where its object would overlap a real prop or another disguised hider
- **THEN** it lands beside it or on top of it, and the two objects do not overlap

#### Scenario: One on top of another
- **WHEN** a disguised hider stands on top of a disguised book and the book slides away
- **THEN** the book is not held in place, and the other one comes down

#### Scenario: Slipper under a low cabinet
- **WHEN** a disguised slipper tries to slide into a gap lower than the mouse
- **THEN** it is blocked at the gap edge, the same as a mouse would be

#### Scenario: Speed check
- **WHEN** a disguised hider's client reports movement faster than the disguised speed allows
- **THEN** the server rejects it and sends a correction

## ADDED Requirements

### Requirement: Turning the object
A disguised hider SHALL be able to turn the object left and right to any angle, standing, sliding or in
the air, with controls separate from the camera. The angle SHALL stay when the control is let go. The
server SHALL hold the angle and send it to everyone who sees the object, and the object's collision and
net body SHALL follow it. A turn that would push the object into another object or deeper into furniture
SHALL NOT happen.

#### Scenario: Lining up with a real book
- **WHEN** a disguised hider holds a turn control and lets it go when the book is parallel to the real one
- **THEN** the book stays at that angle, also while it slides and through a jump, for every player

#### Scenario: Watching the cat
- **WHEN** a disguised hider looks around with the camera
- **THEN** the object does not move

#### Scenario: No room to turn
- **WHEN** a long object lies beside another object and turning would make them overlap
- **THEN** it stops at the last angle that fits, and the server refuses a forced one and sends its own angle back

#### Scenario: Coming back
- **WHEN** a disguised hider reconnects, or the room server restarts, during the disguise
- **THEN** the object has the angle that the server last accepted

### Requirement: Turn controls
On desktop the object SHALL turn with Z and C and with the mouse wheel; on touch with two buttons that
show only while disguised. Every press SHALL turn it by at least one notch of the wheel, however short
it is. The prompt shown while disguised SHALL name the desktop controls.

#### Scenario: A quick tap
- **WHEN** a disguised hider presses and releases C within one frame
- **THEN** the object turns by one notch

#### Scenario: Phone
- **WHEN** a hider on a phone turns into a mug
- **THEN** two turn buttons appear above the mask button and go away when it is a mouse again

### Requirement: A hop is seen and heard
A disguised hider's jump SHALL show a small lean and stretch of the object and a short squash on
landing, for the eye only. Its take-off and landing SHALL be heard by those nearby like a mouse's,
with the landing sounding like an object set down.

#### Scenario: Cat close by
- **WHEN** a disguised mug hops 3 m from the seeker, behind them
- **THEN** the seeker hears the take-off and the landing from that side
