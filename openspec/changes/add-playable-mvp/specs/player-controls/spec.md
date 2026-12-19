# Spec Delta

## Purpose

Lets players move, look, jump, crouch and catch on both desktop (keyboard and mouse) and phones
or tablets (touch), with cameras suited to each role.

## ADDED Requirements

### Requirement: Keyboard and mouse controls
On devices with a fine pointer, the game SHALL use WASD or arrow keys to move, the mouse to look
(with pointer lock after a click on the game view), Space to jump, Shift to crouch, and left
click to catch when the player is the seeker. Esc SHALL release pointer lock and open a pause
overlay without pausing the round.

#### Scenario: Enter the game view
- **WHEN** a desktop player clicks the game view
- **THEN** the pointer is locked and mouse movement turns the camera

#### Scenario: Press Esc during a round
- **WHEN** the player presses Esc
- **THEN** pointer lock is released and an overlay with settings and "Leave room" is shown
- **AND** the round keeps running

### Requirement: Touch controls
On touch devices, the game SHALL show a virtual joystick on the left side of the screen for
movement, use drags on the right side to turn the camera, and show buttons for jump and crouch,
plus a "Catch" button for the seeker. Touch controls SHALL be available in the same release as
keyboard controls.

#### Scenario: Phone player moves and looks
- **WHEN** a phone player drags the left joystick and drags a finger on the right side at the same time
- **THEN** the avatar moves in the joystick direction while the camera turns with the drag

#### Scenario: Seeker on a phone
- **WHEN** the seeker presses the "Catch" button
- **THEN** a catch attempt is made from the center crosshair, the same as a desktop click

### Requirement: Input mode detection
The game SHALL choose touch or keyboard/mouse controls from the device's primary pointer and
SHALL switch to touch controls on the first touch event.

#### Scenario: Tablet with keyboard
- **WHEN** a tablet player touches the screen after using a keyboard
- **THEN** the touch controls appear

### Requirement: Mobile screen handling
On touch devices, the game SHALL request fullscreen and landscape orientation when the round
starts where the browser allows it, SHALL suggest rotating the device in portrait, and SHALL
stop page scrolling, zooming and text selection on the game view.

#### Scenario: Phone in portrait
- **WHEN** a phone is held in portrait during a round
- **THEN** a hint asks the player to rotate the device

#### Scenario: Pinch on the game view
- **WHEN** the player pinches on the game view
- **THEN** the page does not zoom

### Requirement: Role cameras
Hiders SHALL use a third-person camera that does not pass through walls. The seeker SHALL use a
first-person camera with a center crosshair. Ghosts SHALL use a free-fly first-person camera.

#### Scenario: Hider backs into a corner
- **WHEN** a hider's third-person camera would end up inside a wall
- **THEN** the camera moves closer to the avatar so the wall does not block the view

### Requirement: Movement rules
Walking players SHALL have fixed walking speed, slower crouch speed, a lower crouched height
that fits under low furniture, gravity, and a single jump that only starts from the ground.
Seeker and hiders SHALL use the same speeds.

#### Scenario: Crouch under a table
- **WHEN** a player crouches next to a gap lower than standing height but higher than crouched height
- **THEN** the player can move into the gap while crouched and cannot stand up inside it

#### Scenario: Double jump attempt
- **WHEN** a player presses jump while already in the air
- **THEN** nothing happens

### Requirement: Adjustable look sensitivity
Players SHALL be able to change mouse and touch look sensitivity and invert vertical look, and
the setting SHALL be kept in the browser between visits.

#### Scenario: Sensitivity is remembered
- **WHEN** a player changes sensitivity and later opens the game again on the same browser
- **THEN** the same sensitivity is used
