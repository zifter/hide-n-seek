# player-controls Specification

## Purpose

Lets players move, look, jump, crouch and catch on both desktop (keyboard and mouse) and phones
or tablets (touch), with cameras suited to each role.

## Requirements

### Requirement: Keyboard and mouse controls
On devices with a fine pointer, the game SHALL use WASD or arrow keys to move, the mouse to look
(with pointer lock after a click on the game view) and Space to jump. There SHALL be no crouch
key: Shift does nothing for walking players (ghosts use it to fly down). Esc SHALL release pointer
lock and open a pause overlay without pausing the round.

#### Scenario: Enter the game view
- **WHEN** a desktop player clicks the game view
- **THEN** the pointer is locked and mouse movement turns the camera

#### Scenario: Press Esc during a round
- **WHEN** the player presses Esc
- **THEN** pointer lock is released and an overlay with settings and "Leave room" is shown
- **AND** the round keeps running

#### Scenario: Shift while walking
- **WHEN** a hider or the seeker holds Shift while walking
- **THEN** nothing changes: the body keeps its height and its walking speed

### Requirement: Role actions on keyboard and mouse
Role actions SHALL use these keys: the seeker swings the net with the left mouse button or E. Hiders
transform with Q and take or drop cheese with E. Ghosts fly up with Space and down with Shift,
and prank with the left mouse button or E.

#### Scenario: Hider takes cheese
- **WHEN** a desktop hider stands next to cheese and holds E for 1 second
- **THEN** the hider picks up the cheese

### Requirement: Touch interruptions do not leave stuck input
When a touch is cancelled by the system (incoming call, notification, system gesture, app
switch) or the page loses focus or visibility, the game SHALL release the joystick, stop
movement and camera turning, and clear held buttons.

#### Scenario: Notification during a joystick drag
- **WHEN** a player is holding the joystick and the system cancels the touch
- **THEN** the avatar stops and the joystick returns to its center

#### Scenario: App switch while holding a button
- **WHEN** a player switches apps while holding "Down" as a ghost and later comes back
- **THEN** no control is still active

### Requirement: Mobile performance
The game SHALL keep at least 30 frames per second, sustained over a full round, with 10
players on a mid-range phone (the reference device is named in design), on the gray-box map.

#### Scenario: Full room on the reference phone
- **WHEN** a 10-player round runs for 3 minutes on the reference phone
- **THEN** the median frame rate is 30 fps or higher and fewer than 5% of frames take longer than 50 ms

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
first-person camera that shows the net in front of them. Ghosts SHALL use a free-fly first-person camera.

#### Scenario: Hider backs into a corner
- **WHEN** a hider's third-person camera would end up inside a wall
- **THEN** the camera moves closer to the avatar so the wall does not block the view

### Requirement: Adjustable look sensitivity
Players SHALL be able to change mouse and touch look sensitivity and invert vertical look, and
the setting SHALL be kept in the browser between visits.

#### Scenario: Sensitivity is remembered
- **WHEN** a player changes sensitivity and later opens the game again on the same browser
- **THEN** the same sensitivity is used

### Requirement: Touch controls without crouch
On touch devices, the game SHALL show a virtual joystick on the left side for movement, use
drags on the right side to turn the camera, and show a pause button and a jump button, plus a
large net button for the seeker, a transform button with a charge indicator and a cheese button
for hiders, and "Up"/"Down" and "Prank" for ghosts. There SHALL be no crouch button and no crouch
setting. Touch controls SHALL ship in the same release as keyboard controls.

#### Scenario: Phone player moves and looks
- **WHEN** a phone player drags the left joystick and drags a finger on the right side at the same time
- **THEN** the avatar moves in the joystick direction while the camera turns with the drag

#### Scenario: Hider buttons on a phone
- **WHEN** a hider plays on a phone
- **THEN** the buttons shown are pause, jump, transform and cheese, and none of them is a crouch button

#### Scenario: Old crouch setting
- **WHEN** a phone player whose browser still stores the old "crouch button toggles" setting opens the game
- **THEN** the setting is ignored and the pause overlay does not show it

#### Scenario: Pause on a phone
- **WHEN** a phone player taps the pause button
- **THEN** the same overlay as Esc on desktop opens, and the round keeps running

#### Scenario: Ghost on a phone
- **WHEN** a ghost on a phone holds "Up" or "Down"
- **THEN** the ghost flies up or down

#### Scenario: Hider transforms on a phone
- **WHEN** a hider with a charge taps the transform button next to a mug
- **THEN** the hider becomes a mug, and the button shows the charge timer and turns into "back to mouse"

#### Scenario: Seeker on a phone
- **WHEN** the seeker presses the net button
- **THEN** the seeker swings the net in their facing direction, the same as a desktop swing

### Requirement: Walking movement with one body height
Walking players SHALL have a fixed walking speed, one body height per role (there is no
crouching), gravity, and a single jump that only starts from the ground. Seeker and hiders SHALL
use the same speeds. A mouse SHALL enter a gap under furniture only if the gap is at least as high
as the mouse.

#### Scenario: Gap lower than the mouse
- **WHEN** a mouse walks into a gap under furniture that is lower than the mouse
- **THEN** the mouse is stopped at the edge of the gap

#### Scenario: Under a table
- **WHEN** a mouse walks under a table or cabinet whose gap is at least as high as the mouse
- **THEN** the mouse walks in at its full height, and the seeker, who is taller, cannot follow

#### Scenario: Double jump attempt
- **WHEN** a player presses jump while already in the air
- **THEN** nothing happens
